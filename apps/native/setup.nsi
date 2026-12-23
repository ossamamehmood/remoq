Target amd64-unicode
RequestExecutionLevel user
ManifestDPIAware true
Name "Remoq"
OutFile "dist/Remoq-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\Remoq"
SetCompressor zlib
!include FileFunc.nsh
!define ARP "Software\Microsoft\Windows\CurrentVersion\Uninstall\Remoq"
!define APP "Desktop-1.10.0"
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
AutoCloseWindow true
Section
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/UPDATE" $1
  IfErrors normal
  Sleep 3000
normal:
  SetOutPath "$INSTDIR\${APP}"
  SetOverwrite on
  ClearErrors
  File /r "dist\Remoq-win32-x64\*.*"
  IfErrors failed
  SetOutPath "$INSTDIR"
  File "dist\Remoq-win32-x64\resources\remoq.exe"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Remoq.lnk" "$INSTDIR\${APP}\Remoq.exe"
  CreateShortcut "$DESKTOP\Remoq.lnk" "$INSTDIR\${APP}\Remoq.exe"
  WriteRegStr HKCU "${ARP}" "DisplayName" "Remoq"
  WriteRegStr HKCU "${ARP}" "DisplayVersion" "1.10.0"
  WriteRegStr HKCU "${ARP}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  IfErrors failed
  IfSilent silent launch
silent:
  ClearErrors
  ${GetOptions} $0 "/UPDATE" $1
  IfErrors done
launch:
  Exec '"$INSTDIR\${APP}\Remoq.exe"'
  Goto done
failed:
  SetErrorLevel 1
  MessageBox MB_OK "Close Remoq and try installing again." /SD IDOK
  Abort
done:
SectionEnd
Section "Uninstall"
  Delete "$INSTDIR\${APP}\Remoq.exe"
  IfFileExists "$INSTDIR\${APP}\Remoq.exe" 0 closed
  MessageBox MB_OK "Close Remoq and try again." /SD IDOK
  SetErrorLevel 1
  Abort
closed:
  RMDir /r "$INSTDIR\${APP}"
  Delete "$INSTDIR\remoq.exe"
  Delete "$SMPROGRAMS\Remoq.lnk"
  Delete "$DESKTOP\Remoq.lnk"
  Delete "$INSTDIR\Uninstall.exe"
  DeleteRegKey HKCU "${ARP}"
  RMDir "$INSTDIR"
SectionEnd
