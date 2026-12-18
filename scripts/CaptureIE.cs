using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class Trident {
    const int GWL_STYLE = -16, WS_THICKFRAME = 0x40000, WS_POPUP = unchecked((int)0x80000000);
    const int GWL_EXSTYLE = -20, WS_EX_LAYERED = 0x80000, WS_EX_TRANSPARENT = 0x20,
        WS_EX_NOACTIVATE = 0x8000000, WS_EX_TOOLWINDOW = 0x80, WS_EX_APPWINDOW = 0x40000;
    const int SWP_FRAMECHANGED = 0x20, SWP_NOACTIVATE = 0x10, SWP_SHOWWINDOW = 0x40,
        LWA_ALPHA = 2, PW_RENDERFULLCONTENT = 2;
    static readonly IntPtr HWND_BOTTOM = new IntPtr(1);
    delegate bool EnumProc(IntPtr window, IntPtr data);
    [DllImport("user32.dll", CharSet=CharSet.Unicode, SetLastError=true)] static extern IntPtr CreateDesktop(
        string name, string device, IntPtr devMode, int flags, int access, IntPtr attributes);
    [DllImport("user32.dll", SetLastError=true)] static extern bool SetThreadDesktop(IntPtr desktop);
    [DllImport("user32.dll")] static extern bool CloseDesktop(IntPtr desktop);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr root, EnumProc callback, IntPtr data);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder name, int size);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window, out Rectangle rect);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr window, int index);
    [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr window, int index, int value);
    [DllImport("user32.dll")] static extern bool SetLayeredWindowAttributes(IntPtr window, int key, byte alpha, int flags);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr window, IntPtr after, int left, int top, int width, int height, int flags);
    [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr window, IntPtr hdc, int flags);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);

    public static IntPtr FindServer(IntPtr root) {
        IntPtr server = IntPtr.Zero;
        EnumChildWindows(root, (child, unused) => {
            var name = new StringBuilder(256);
            GetClassName(child, name, name.Capacity);
            if (name.ToString() == "Internet Explorer_Server") server = child;
            return server == IntPtr.Zero;
        }, IntPtr.Zero);
        if (server == IntPtr.Zero) throw new Exception("No MSHTML content window");
        return server;
    }

    public static Size ClientSize(IntPtr window) {
        Rectangle rect;
        if (!GetClientRect(window, out rect)) throw new Exception("Cannot measure IE content");
        return rect.Size;
    }

    public static void PrepareInvisible(IntPtr root, int width, int height) {
        int style = GetWindowLong(root, GWL_EXSTYLE) & ~WS_EX_APPWINDOW;
        style |= WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW;
        SetWindowLong(root, GWL_EXSTYLE, style);
        if (!SetLayeredWindowAttributes(root, 0, 0, LWA_ALPHA)) throw new Exception("Cannot hide IE");
        SetWindowLong(root, GWL_STYLE, (GetWindowLong(root, GWL_STYLE) & ~WS_THICKFRAME) | WS_POPUP);
        if (!SetWindowPos(root, HWND_BOTTOM, 0, 0, width, height, SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_FRAMECHANGED))
            throw new Exception("Cannot start background rendering");
    }

    public static void ResizeInvisible(IntPtr root, int width, int height) {
        if (!SetWindowPos(root, HWND_BOTTOM, 0, 0, width, height, SWP_NOACTIVATE))
            throw new Exception("Cannot resize background rendering");
    }

    public static void Capture(IntPtr server, int width, int height, string path) {
        Size actual = ClientSize(server);
        if (actual != new Size(width, height)) throw new Exception("Unexpected IE content size: " + actual);
        using (var bitmap = new Bitmap(width, height, PixelFormat.Format32bppRgb)) {
            using (var graphics = Graphics.FromImage(bitmap)) {
                IntPtr dc = graphics.GetHdc();
                try {
                    if (!PrintWindow(server, dc, PW_RENDERFULLCONTENT)) throw new Exception("PrintWindow failed");
                } finally { graphics.ReleaseHdc(dc); }
            }
            var center = bitmap.GetPixel(width/2, height/2);
            for (int row = 0; row < height; row += 16) {
                if (bitmap.GetPixel(width/2, row) == center) continue;
                bitmap.Save(path, ImageFormat.Png);
                return;
            }
            throw new Exception("Empty IE frame");
        }
    }

    static void RunOnPrivateDesktop(int port, int mode, int width, int height, string path, bool calendar) {
        if (SetThreadDpiAwarenessContext(new IntPtr(-4)) == IntPtr.Zero) throw new Exception("Cannot use physical pixels");
        IntPtr desktop = CreateDesktop("CodexMSHTML_" + Guid.NewGuid().ToString("N"), null, IntPtr.Zero, 0, 0x01FF, IntPtr.Zero);
        if (desktop == IntPtr.Zero) throw new Exception("Cannot create a private desktop: " + Marshal.GetLastWin32Error());
        if (!SetThreadDesktop(desktop)) {
            int error = Marshal.GetLastWin32Error();
            CloseDesktop(desktop);
            throw new Exception("Cannot attach the background renderer to its private desktop: " + error);
        }
        IntPtr foreground = GetForegroundWindow();
        var ieMedium = Type.GetTypeFromCLSID(new Guid("D5E8041D-920F-45e9-B8FB-B1DEB82C6E5E"));
        dynamic browser = Activator.CreateInstance(ieMedium);
        try {
            IntPtr root = new IntPtr((int)browser.HWND);
            if (root == IntPtr.Zero || IsWindowVisible(root)) throw new Exception("Expected a new hidden IE instance");
            PrepareInvisible(root, width, height);
            browser.Silent = true;
            browser.Navigate2("http://127.0.0.1:" + port + "/index.html");
            var timer = Stopwatch.StartNew();
            do {
                Thread.Sleep(50);
                if (timer.Elapsed.TotalSeconds > 15) throw new Exception("IE did not finish loading");
            } while (browser.Busy || (int)browser.ReadyState != 4);
            dynamic document = browser.Document;
            int expectedDocumentMode = mode == 6 ? 7 : mode;
            if ((int)document.documentMode != expectedDocumentMode) throw new Exception("Unexpected IE document mode: " + document.documentMode);
            IntPtr server = FindServer(root);
            Size size = ClientSize(server);
            ResizeInvisible(root, (int)browser.Width + width - size.Width, (int)browser.Height + height - size.Height);
            Thread.Sleep(350);
            if (calendar) {
                document.getElementById("openCalendar").click();
                Thread.Sleep(400);
                if (document.getElementById("calendar").offsetWidth <= 0) throw new Exception("Calendar did not open");
                dynamic months = document.getElementById("calMonth");
                int initial = (int)months.selectedIndex;
                document.getElementById("prevMonth").click();
                if ((int)months.selectedIndex != initial - 1) throw new Exception("Previous month failed");
                document.getElementById("nextMonth").click();
                if ((int)months.selectedIndex != initial) throw new Exception("Next month failed");
                Thread.Sleep(150);
            }
            Capture(server, width, height, path);
            dynamic screen = document.parentWindow.screen;
            Console.WriteLine("IE{0} (document mode {1}) {2}x{3} DPI={4}/{5} foregroundUnchanged={6} {7}",
                mode, expectedDocumentMode,
                width, height, (int)screen.deviceXDPI, (int)screen.logicalXDPI, foreground == GetForegroundWindow(), path);
        } finally {
            try { browser.Quit(); }
            finally { CloseDesktop(desktop); }
        }
    }

    static void Run(int port, int mode, int width, int height, string path, bool calendar) {
        Exception failure = null;
        var renderer = new Thread(() => {
            try { RunOnPrivateDesktop(port, mode, width, height, path, calendar); }
            catch (Exception error) { failure = error; }
        });
        renderer.SetApartmentState(ApartmentState.STA);
        renderer.Start();
        renderer.Join();
        if (failure != null) throw failure;
    }

    [STAThread]
    public static int Main(string[] args) {
        try {
            Run(int.Parse(args[0]), int.Parse(args[1]), int.Parse(args[2]), int.Parse(args[3]), args[4], Array.IndexOf(args,"--calendar") >= 0);
            return 0;
        } catch (Exception error) {
            Console.Error.WriteLine(error.Message);
            return 1;
        }
    }
}
