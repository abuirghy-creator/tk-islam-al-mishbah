/**
 * Generator installer & shortcut resmi untuk Laptop / PC Windows 7, 8, 8.1, 10, dan 11.
 * Menggunakan Windows Script Host (WScript.Shell) bawaan Windows 7+ sehingga
 * berjalan aman pada 32-bit/64-bit (termasuk path "Program Files (x86)")
 * tanpa hak Administrator dan tanpa memerlukan runtime tambahan.
 */

function sanitizeAppUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return 'https://localhost:3000/';
    }
    // Hapus karakter berbahaya untuk batch script Windows
    return parsed.href.replace(/["&|<>^%`\r\n]/g, '');
  } catch {
    return 'https://localhost:3000/';
  }
}

export function buildWindowsInstallerBat(appUrl: string, appName = 'TK Islam Al Mishbah'): string {
  const safeUrl = sanitizeAppUrl(appUrl);
  const safeOrigin = (() => {
    try {
      return new URL(safeUrl).origin;
    } catch {
      return safeUrl.replace(/\/+$/, '');
    }
  })();
  const iconUrl = `${safeOrigin}/favicon.ico`;
  const safeName = appName.replace(/[^a-zA-Z0-9\s\-]/g, '').trim() || 'TK Islam Al Mishbah';

  const lines = [
    '@echo off',
    'setlocal EnableExtensions',
    'title Installer Aplikasi Desktop - ' + safeName + ' (Windows 7 / 8 / 10 / 11)',
    'color 2F',
    'echo ========================================================================',
    'echo    INSTALLER APLIKASI DESKTOP - ' + safeName.toUpperCase(),
    'echo    Mendukung Laptop / PC Windows 7, Windows 8, Windows 10, Windows 11',
    'echo ========================================================================',
    'echo.',
    'set "APP_NAME=' + safeName + '"',
    'set "APP_URL=' + safeUrl + '"',
    'set "ICON_URL=' + iconUrl + '"',
    'set "INSTALL_DIR=%LOCALAPPDATA%\\TK-Islam-Al-Mishbah"',
    'set "ICON_FILE=%INSTALL_DIR%\\al-mishbah.ico"',
    'set "VBS_FILE=%INSTALL_DIR%\\create-shortcuts.vbs"',
    'set "UNINSTALL_FILE=%INSTALL_DIR%\\Uninstall-TK-Al-Mishbah.bat"',
    '',
    'if not exist "%INSTALL_DIR%" mkdir "%INSTALL_DIR%"',
    '',
    'echo [1/4] Mendeteksi browser terbaik pada PC/Laptop Windows Anda...',
    'set "BROWSER_EXE="',
    'set "BROWSER_MODE=app"',
    '',
    'if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER_EXE=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"',
    'if not defined BROWSER_EXE if exist "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER_EXE=%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"',
    'if not defined BROWSER_EXE if exist "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER_EXE=%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe"',
    'if not defined BROWSER_EXE if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" set "BROWSER_EXE=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"',
    'if not defined BROWSER_EXE if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" set "BROWSER_EXE=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"',
    'if not defined BROWSER_EXE if exist "%ProgramFiles%\\BraveSoftware\\Brave-Browser\\Application\\brave.exe" set "BROWSER_EXE=%ProgramFiles%\\BraveSoftware\\Brave-Browser\\Application\\brave.exe"',
    'if not defined BROWSER_EXE if exist "%ProgramFiles(x86)%\\BraveSoftware\\Brave-Browser\\Application\\brave.exe" set "BROWSER_EXE=%ProgramFiles(x86)%\\BraveSoftware\\Brave-Browser\\Application\\brave.exe"',
    'if not defined BROWSER_EXE if exist "%LocalAppData%\\Supermium\\Application\\chrome.exe" set "BROWSER_EXE=%LocalAppData%\\Supermium\\Application\\chrome.exe"',
    'if not defined BROWSER_EXE if exist "%ProgramFiles%\\Supermium\\Application\\chrome.exe" set "BROWSER_EXE=%ProgramFiles%\\Supermium\\Application\\chrome.exe"',
    '',
    'if defined BROWSER_EXE (',
    '  echo       Browser ditemukan: "%BROWSER_EXE%"',
    '  echo       Mode jendela aplikasi mandiri ^(Standalone Desktop App^) AKTIF.',
    ') else (',
    '  set "BROWSER_MODE=url"',
    '  echo       Chrome/Edge tidak ditemukan, menggunakan browser default Windows.',
    ')',
    '',
    'echo [2/4] Mengunduh ikon logo resmi TK Islam Al Mishbah...',
    'where curl >nul 2>&1',
    'if %errorlevel%==0 (',
    '  curl -fsSL "%ICON_URL%" -o "%ICON_FILE%" >nul 2>&1',
    ') else (',
    '  certutil -urlcache -split -f "%ICON_URL%" "%ICON_FILE%" >nul 2>&1',
    ')',
    '',
    'echo [3/4] Membuat pintasan di Desktop dan Start Menu Windows...',
    '> "%VBS_FILE%" echo Set WshShell = CreateObject("WScript.Shell")',
    '>> "%VBS_FILE%" echo Set fso = CreateObject("Scripting.FileSystemObject")',
    '>> "%VBS_FILE%" echo Set procEnv = WshShell.Environment("PROCESS")',
    '>> "%VBS_FILE%" echo appName = procEnv("APP_NAME")',
    '>> "%VBS_FILE%" echo appUrl = procEnv("APP_URL")',
    '>> "%VBS_FILE%" echo browserExe = procEnv("BROWSER_EXE")',
    '>> "%VBS_FILE%" echo browserMode = procEnv("BROWSER_MODE")',
    '>> "%VBS_FILE%" echo installDir = procEnv("INSTALL_DIR")',
    '>> "%VBS_FILE%" echo iconFile = procEnv("ICON_FILE")',
    '>> "%VBS_FILE%" echo uninstallFile = procEnv("UNINSTALL_FILE")',
    '>> "%VBS_FILE%" echo desktopPath = WshShell.SpecialFolders("Desktop")',
    '>> "%VBS_FILE%" echo programsPath = WshShell.SpecialFolders("Programs")',
    '>> "%VBS_FILE%" echo appFolder = programsPath ^& "\\" ^& appName',
    '>> "%VBS_FILE%" echo If Not fso.FolderExists(appFolder) Then fso.CreateFolder(appFolder)',
    '>> "%VBS_FILE%" echo Sub MakeShortcut(shortcutBase)',
    '>> "%VBS_FILE%" echo   If browserMode = "app" And browserExe ^<^> "" Then',
    '>> "%VBS_FILE%" echo     Set sc = WshShell.CreateShortcut(shortcutBase ^& ".lnk")',
    '>> "%VBS_FILE%" echo     sc.TargetPath = browserExe',
    '>> "%VBS_FILE%" echo     sc.Arguments = "--app=" ^& Chr(34) ^& appUrl ^& Chr(34)',
    '>> "%VBS_FILE%" echo     sc.WorkingDirectory = installDir',
    '>> "%VBS_FILE%" echo     sc.Description = "Aplikasi Sistem Informasi Akademik & Presensi " ^& appName',
    '>> "%VBS_FILE%" echo     If fso.FileExists(iconFile) Then sc.IconLocation = iconFile ^& ",0"',
    '>> "%VBS_FILE%" echo     sc.Save',
    '>> "%VBS_FILE%" echo   Else',
    '>> "%VBS_FILE%" echo     Set sc = WshShell.CreateShortcut(shortcutBase ^& ".url")',
    '>> "%VBS_FILE%" echo     sc.TargetPath = appUrl',
    '>> "%VBS_FILE%" echo     sc.Save',
    '>> "%VBS_FILE%" echo   End If',
    '>> "%VBS_FILE%" echo End Sub',
    '>> "%VBS_FILE%" echo MakeShortcut desktopPath ^& "\\" ^& appName',
    '>> "%VBS_FILE%" echo MakeShortcut appFolder ^& "\\" ^& appName',
    '>> "%VBS_FILE%" echo Set unSc = WshShell.CreateShortcut(appFolder ^& "\\Hapus Instalasi " ^& appName ^& ".lnk")',
    '>> "%VBS_FILE%" echo unSc.TargetPath = uninstallFile',
    '>> "%VBS_FILE%" echo unSc.Description = "Hapus pintasan aplikasi desktop " ^& appName',
    '>> "%VBS_FILE%" echo unSc.Save',
    '',
    'cscript //nologo "%VBS_FILE%"',
    'del /q "%VBS_FILE%" >nul 2>&1',
    '',
    'echo [4/4] Menyiapkan skrip hapus instalasi ^(Uninstaller^)...',
    '> "%UNINSTALL_FILE%" echo @echo off',
    '>> "%UNINSTALL_FILE%" echo title Hapus Instalasi - ' + safeName,
    '>> "%UNINSTALL_FILE%" echo echo Menghapus pintasan ' + safeName + ' dari Desktop dan Start Menu...',
    '>> "%UNINSTALL_FILE%" echo del /q "%%USERPROFILE%%\\Desktop\\' + safeName + '.lnk" ^>nul 2^>^&1',
    '>> "%UNINSTALL_FILE%" echo del /q "%%USERPROFILE%%\\Desktop\\' + safeName + '.url" ^>nul 2^>^&1',
    '>> "%UNINSTALL_FILE%" echo del /q "%%USERPROFILE%%\\OneDrive\\Desktop\\' + safeName + '.lnk" ^>nul 2^>^&1',
    '>> "%UNINSTALL_FILE%" echo del /q "%%USERPROFILE%%\\OneDrive\\Desktop\\' + safeName + '.url" ^>nul 2^>^&1',
    '>> "%UNINSTALL_FILE%" echo rmdir /s /q "%%APPDATA%%\\Microsoft\\Windows\\Start Menu\\Programs\\' + safeName + '" ^>nul 2^>^&1',
    '>> "%UNINSTALL_FILE%" echo echo Selesai! Pintasan aplikasi telah dihapus.',
    '>> "%UNINSTALL_FILE%" echo pause',
    '',
    'echo.',
    'echo ========================================================================',
    'echo   INSTALASI BERHASIL! Aplikasi ' + safeName + ' siap digunakan.',
    'echo   - Ikon pintasan tersedia di DESKTOP Anda',
    'echo   - Juga tersedia di START MENU ^> ' + safeName,
    'echo ========================================================================',
    'echo.',
    'echo Membuka aplikasi ' + safeName + ' sekarang...',
    'if "%BROWSER_MODE%"=="app" (',
    '  start "" "%BROWSER_EXE%" --app="%APP_URL%"',
    ') else (',
    '  start "" "%APP_URL%"',
    ')',
    'timeout /t 4 >nul',
    'exit /b 0'
  ];

  return lines.join('\r\n') + '\r\n';
}

export function downloadWindowsInstaller(appUrl: string, appName = 'TK Islam Al Mishbah'): void {
  const batContent = buildWindowsInstallerBat(appUrl, appName);
  const blob = new Blob([batContent], { type: 'application/octet-stream' });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = 'Install-TK-Al-Mishbah-Windows.bat';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
}
