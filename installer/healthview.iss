; HealthView setup wizard (Inno Setup 6, https://jrsoftware.org/isinfo.php)
; Build:   ISCC.exe installer\healthview.iss        Output: HealthView-Setup.exe in the project folder
; Look:    HUD colors like the IronMan J.A.R.V.I.S. installer. Colors in the code are BGR: $FFD319 = cyan #19d3ff, $3D9AFF = orange #ff9a3d.
; Flow:    wizard asks for your health folder, then install-healthview.ps1 runs hidden (-FromWizard -StatusFile ...)
;          and the wizard shows its progress lines. No admin rights. Python + packages are downloaded online.
; The installer is NOT code-signed, so Windows SmartScreen will warn ("More info" > "Run anyway").
#define VerFile FileOpen(SourcePath + "..\VERSION")
#define AppVersion Trim(FileRead(VerFile))
#expr FileClose(VerFile)

[Setup]
AppId={{B6C2F1E4-3D5A-4B0E-9C57-7A1E2D4F8A10}
AppName=HealthView
AppVersion={#AppVersion}
AppPublisher=ChrisMan4000
AppPublisherURL=https://github.com/ChrisMan4000/HealthView
DefaultDirName={localappdata}\HealthView
DisableProgramGroupPage=yes
DisableDirPage=yes
PrivilegesRequired=lowest
OutputDir=..
OutputBaseFilename=HealthView-Setup
SetupIconFile=..\healthview.ico
UninstallDisplayIcon={app}\healthview.ico
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
WizardImageFile=wizard-side.bmp,wizard-side-150.bmp,wizard-side-200.bmp
WizardSmallImageFile=wizard-small.bmp,wizard-small-150.bmp,wizard-small-200.bmp

[Languages]
Name: "german"; MessagesFile: "compiler:Languages\German.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Messages]
english.WelcomeLabel1=HealthView
english.WelcomeLabel2=A private health dashboard that runs only on your PC.%n%nHealthView reads the lab reports, doctor letters, invoices and Apple Health export in one folder and shows them as one HUD: timeline, lab trends, 3D body map, costs. Nothing is uploaded.%n%nNext you choose your health folder.
english.FinishedHeadingLabel=Setup finished
german.WelcomeLabel1=HealthView
german.WelcomeLabel2=Ein privates Gesundheits-Dashboard, das nur auf Ihrem PC läuft.%n%nHealthView liest Laborbefunde, Arztbriefe, Rechnungen und den Apple-Health-Export aus einem Ordner und zeigt alles als HUD: Zeitachse, Laborverläufe, 3D-Körperkarte, Kosten. Es wird nichts hochgeladen.%n%nAls Nächstes wählen Sie Ihren Gesundheitsordner.
german.FinishedHeadingLabel=Installation abgeschlossen

[CustomMessages]
english.FolderTitle=Your health folders
english.FolderDesc=Which folder holds your lab reports, doctor letters and scans?
english.FolderText=HealthView reads these folders and all their subfolders (PDF, photos, scans, Excel, Apple Health export.zip). Add more than one if your files are spread out. It only reads: your files are never changed, moved or uploaded.
english.FolderBrowse=Add another folder...
english.FolderRemove=Remove selected
english.FolderPick=Choose your health folder
english.FolderNone=Please add at least one folder.
english.JarvisText=J.A.R.V.I.S. was found on this PC. HealthView can add a button to its HUD that opens this dashboard.
english.JarvisCheck=Add HealthView to the J.A.R.V.I.S. HUD
english.PrivacyLink=How your privacy is protected
english.AiText=Optional chat box: install LM Studio and a Gemma 4 model. HealthView then starts them for you when you click the chat box. Your questions never leave this PC.
english.AiLink=Get LM Studio
english.Step=Step %1 of 5: %2
english.Starting=Starting the setup script...
english.Continuing=Programs installed. Continuing in a fresh process...
english.Launch=Start HealthView now
english.FinishOk=HealthView is installed.%n%n1. Double-click the HealthView icon on your desktop.%n2. Choose a 4-digit PIN the first time. Nobody without the PIN sees your data.%n3. No files yet? Click DEMO on the lock screen to look around with an invented patient.%n%nHealthView is not a medical device. It does not diagnose. Talk to your doctor about your results.
english.FinishFail=The setup script ended with code %1.%n%nOpen this log - its last lines name the real cause:%n%2%n%nUsual causes: no Python 3.10+ on this PC, no internet, or Windows refused the Python folder link. Running this installer a second time fixes most of them. Otherwise see the README (Troubleshooting).
german.FolderTitle=Ihre Gesundheitsordner
german.FolderDesc=In welchem Ordner liegen Ihre Laborbefunde, Arztbriefe und Scans?
german.FolderText=HealthView liest diese Ordner mit allen Unterordnern (PDF, Fotos, Scans, Excel, Apple-Health export.zip). Fügen Sie mehrere hinzu, wenn Ihre Dateien verteilt liegen. Es wird nur gelesen: Ihre Dateien werden nie verändert, verschoben oder hochgeladen.
german.FolderBrowse=Ordner hinzufügen...
german.FolderRemove=Entfernen
german.FolderPick=Gesundheitsordner wählen
german.FolderNone=Bitte fügen Sie mindestens einen Ordner hinzu.
german.JarvisText=J.A.R.V.I.S. wurde auf diesem PC gefunden. HealthView kann dessen HUD eine Schaltfläche hinzufügen, die dieses Dashboard öffnet.
german.JarvisCheck=HealthView zum J.A.R.V.I.S.-HUD hinzufügen
german.PrivacyLink=So wird Ihre Privatsphäre geschützt
german.AiText=Optionale Chat-Box: LM Studio und ein Gemma-4-Modell installieren. HealthView startet sie dann beim Klick auf die Chat-Box für Sie. Ihre Fragen verlassen diesen PC nie.
german.AiLink=LM Studio holen
german.Step=Schritt %1 von 5: %2
german.Starting=Setup-Skript wird gestartet...
german.Continuing=Programme installiert. Weiter in einem frischen Prozess...
german.Launch=HealthView jetzt starten
german.FinishOk=HealthView ist installiert.%n%n1. Doppelklick auf das HealthView-Symbol auf dem Desktop.%n2. Beim ersten Start eine 4-stellige PIN wählen. Ohne PIN sieht niemand Ihre Daten.%n3. Noch keine Dateien? Auf dem Sperrbildschirm DEMO klicken, dann sehen Sie einen erfundenen Patienten.%n%nHealthView ist kein Medizinprodukt und stellt keine Diagnose. Besprechen Sie Ihre Werte mit Ihrer Ärztin oder Ihrem Arzt.
german.FinishFail=Das Setup-Skript endete mit Code %1.%n%nÖffnen Sie dieses Protokoll - die letzten Zeilen nennen die wirkliche Ursache:%n%2%n%nHäufige Ursachen: kein Python 3.10+ auf diesem PC, kein Internet, oder Windows hat die Verknüpfung des Python-Ordners abgelehnt. Ein zweiter Lauf dieses Setups behebt die meisten davon. Sonst lesen Sie die README (Fehlersuche).

[Files]
Source: "..\*"; DestDir: "{app}"; Excludes: "installer,docs,data,data-demo,.venv,python,.git,.github,*.exe,__pycache__,*.pyc,healthview-pin.json,healthview-config.json"; Flags: recursesubdirs createallsubdirs

[Run]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{app}\start-healthview.ps1"""; Description: "{cm:Launch}"; Flags: postinstall nowait skipifsilent runhidden; Check: SetupOk

[UninstallDelete]
; the setup script creates the Python environment, caches and logs inside the folder: remove all of it
Type: filesandordirs; Name: "{app}"

[Code]
const
  CBg     = $18120B;   { #0b1218 }
  CCyan   = $FFD319;   { #19d3ff }
  COrange = $3D9AFF;   { #ff9a3d }
  CText   = $F5E9BF;   { #bfe9f5 }

function DwmSetWindowAttribute(hwnd: HWND; dwAttribute: DWORD; var pvAttribute: DWORD; cbAttribute: DWORD): Longint;
  external 'DwmSetWindowAttribute@dwmapi.dll stdcall delayload';

{ small message pump so the wizard window stays responsive while the script runs }
type
  TMsg = record
    hwnd: LongWord; message: LongWord; wParam: Longint; lParam: Longint; time: LongWord; ptx: Longint; pty: Longint;
  end;
function PeekMessageW(var lpMsg: TMsg; hWnd: LongWord; wMsgFilterMin, wMsgFilterMax, wRemoveMsg: LongWord): Longint;
  external 'PeekMessageW@user32.dll stdcall';
function TranslateMessage(var lpMsg: TMsg): Longint;
  external 'TranslateMessage@user32.dll stdcall';
function DispatchMessageW(var lpMsg: TMsg): Longint;
  external 'DispatchMessageW@user32.dll stdcall';

procedure PumpMessages;
var Msg: TMsg;
begin
  while PeekMessageW(Msg, 0, 0, 0, 1) <> 0 do
  begin
    TranslateMessage(Msg);
    DispatchMessageW(Msg);
  end;
end;

var
  FolderPage: TWizardPage;
  FolderList: TListBox;
  FolderBtn: TNewButton;
  FolderDel: TNewButton;
  JarvisBox: TNewCheckBox;
  JarvisStatic: String;
  StatusPath: String;
  SetupCode: Integer;

function PsExe: String;
begin
  Result := ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe');
end;

function SetupOk: Boolean;
begin
  Result := (SetupCode = 0);
end;

{ J.A.R.V.I.S. (OpenJarvis) HUD folder on this PC, or '' when it is not installed }
function FindJarvisStatic: String;
var Cand: array[0..2] of String; I: Integer;
begin
  Result := '';
  Cand[0] := ExpandConstant('{%USERPROFILE}') + '\OpenJarvis';
  Cand[1] := ExpandConstant('{%JARVIS_HOME|}');
  Cand[2] := ExpandConstant('{localappdata}') + '\OpenJarvis';
  for I := 0 to 2 do
    if (Cand[I] <> '') and FileExists(Cand[I] + '\src\openjarvis\server\static\hud.html') then
    begin
      Result := Cand[I] + '\src\openjarvis\server\static';
      Exit;
    end;
end;

function GetHealthFolder(Param: String): String;
var I: Integer;
begin
  { several folders are passed to the setup script separated by | }
  Result := '';
  for I := 0 to FolderList.Items.Count - 1 do
  begin
    if Result <> '' then Result := Result + '|';
    Result := Result + RemoveBackslash(Trim(FolderList.Items[I]));
  end;
end;

procedure LinkClick(Sender: TObject);
var ErrorCode: Integer;
begin
  ShellExec('open', TNewStaticText(Sender).Hint, '', '', SW_SHOWNORMAL, ewNoWait, ErrorCode);
end;

function AddText(Page: TWizardPage; var Y: Integer; const Txt: String; AColor: TColor; Bold: Boolean): TNewStaticText;
begin
  Result := TNewStaticText.Create(Page);
  Result.Parent := Page.Surface;
  Result.Left := 0;
  Result.Top := Y;
  Result.Width := Page.SurfaceWidth;
  Result.AutoSize := True;
  Result.WordWrap := True;
  Result.Caption := Txt;
  Result.Font.Color := AColor;
  if Bold then Result.Font.Style := [fsBold];
  Y := Y + Result.Height + ScaleY(8);
end;

function AddLink(Page: TWizardPage; var Y: Integer; const Txt, Url: String): TNewStaticText;
begin
  Result := AddText(Page, Y, Txt + '  -  ' + Url, CCyan, False);
  Result.Font.Style := [fsUnderline];
  Result.Cursor := crHand;
  Result.Hint := Url;
  Result.OnClick := @LinkClick;
end;

procedure ThemeFrame(Wnd: HWND);
var V: DWORD;
begin
  try
    V := 1; DwmSetWindowAttribute(Wnd, 20, V, 4);       { dark mode frame }
    V := CBg; DwmSetWindowAttribute(Wnd, 35, V, 4);     { title bar color }
    V := CBg; DwmSetWindowAttribute(Wnd, 34, V, 4);     { border color }
    V := CCyan; DwmSetWindowAttribute(Wnd, 36, V, 4);   { title text color }
  except
  end;
end;

procedure ThemeWizard;
begin
  ThemeFrame(WizardForm.Handle);
  WizardForm.Color := CBg;
  WizardForm.MainPanel.Color := CBg;
  WizardForm.InnerPage.Color := CBg;
  WizardForm.WelcomePage.Color := CBg;
  WizardForm.FinishedPage.Color := CBg;
  WizardForm.ReadyPage.Color := CBg;
  WizardForm.InstallingPage.Color := CBg;
  WizardForm.PageNameLabel.Font.Color := CCyan;
  WizardForm.PageDescriptionLabel.Font.Color := CText;
  WizardForm.WelcomeLabel1.Font.Color := CCyan;
  WizardForm.WelcomeLabel2.Font.Color := CText;
  WizardForm.FinishedHeadingLabel.Font.Color := CCyan;
  WizardForm.FinishedLabel.Font.Color := CText;
  WizardForm.ReadyLabel.Font.Color := CText;
  WizardForm.StatusLabel.Font.Color := COrange;
  WizardForm.FilenameLabel.Font.Color := CText;
  WizardForm.RunList.Color := CBg;
  WizardForm.RunList.Font.Color := COrange;
  WizardForm.RunList.Font.Style := [fsBold];
end;

procedure BrowseClick(Sender: TObject);
var Dir: String; I: Integer; Have: Boolean;
begin
  Dir := '';
  if BrowseForFolder(CustomMessage('FolderPick'), Dir, False) then
  begin
    Dir := RemoveBackslash(Dir);
    Have := False;
    for I := 0 to FolderList.Items.Count - 1 do
      if CompareText(RemoveBackslash(FolderList.Items[I]), Dir) = 0 then Have := True;
    if not Have then FolderList.Items.Add(Dir);
  end;
end;

procedure DelClick(Sender: TObject);
begin
  if FolderList.ItemIndex >= 0 then
    FolderList.Items.Delete(FolderList.ItemIndex);
end;

procedure InitializeWizard;
var Y: Integer;
begin
  ThemeWizard;
  StatusPath := ExpandConstant('{tmp}\healthview-status.txt');
  SetupCode := 0;
  WizardForm.WizardSmallBitmapImage.Left := WizardForm.WizardSmallBitmapImage.Left - ScaleX(14);
  WizardForm.PageNameLabel.Width := WizardForm.WizardSmallBitmapImage.Left - WizardForm.PageNameLabel.Left - ScaleX(8);
  WizardForm.PageDescriptionLabel.Width := WizardForm.WizardSmallBitmapImage.Left - WizardForm.PageDescriptionLabel.Left - ScaleX(8);

  FolderPage := CreateCustomPage(wpWelcome, CustomMessage('FolderTitle'), CustomMessage('FolderDesc'));
  FolderPage.Surface.Color := CBg;
  Y := 0;
  AddText(FolderPage, Y, CustomMessage('FolderText'), CText, False);
  FolderList := TListBox.Create(FolderPage);
  FolderList.Parent := FolderPage.Surface;
  FolderList.Left := 0;
  FolderList.Top := Y;
  FolderList.Width := FolderPage.SurfaceWidth;
  FolderList.Height := ScaleY(58);
  FolderList.Anchors := [akLeft, akTop, akRight];
  FolderList.Color := $241C14;
  FolderList.Font.Color := CText;
  Y := Y + FolderList.Height + ScaleY(6);
  FolderBtn := TNewButton.Create(FolderPage);
  FolderBtn.Parent := FolderPage.Surface;
  FolderBtn.Left := 0;
  FolderBtn.Top := Y;
  FolderBtn.Width := ScaleX(150);
  FolderBtn.Height := ScaleY(23);
  FolderBtn.Caption := CustomMessage('FolderBrowse');
  FolderBtn.OnClick := @BrowseClick;
  FolderDel := TNewButton.Create(FolderPage);
  FolderDel.Parent := FolderPage.Surface;
  FolderDel.Left := ScaleX(158);
  FolderDel.Top := Y;
  FolderDel.Width := ScaleX(110);
  FolderDel.Height := ScaleY(23);
  FolderDel.Caption := CustomMessage('FolderRemove');
  FolderDel.OnClick := @DelClick;
  Y := Y + FolderBtn.Height + ScaleY(12);
  AddLink(FolderPage, Y, CustomMessage('PrivacyLink'), 'https://github.com/ChrisMan4000/HealthView/blob/main/PRIVACY.md');
  Y := Y + ScaleY(10);
  AddText(FolderPage, Y, CustomMessage('AiText'), CText, False);
  AddLink(FolderPage, Y, CustomMessage('AiLink'), 'https://lmstudio.ai');
  JarvisStatic := FindJarvisStatic;
  if JarvisStatic <> '' then
  begin
    Y := Y + ScaleY(10);
    AddText(FolderPage, Y, CustomMessage('JarvisText'), CText, False);
    JarvisBox := TNewCheckBox.Create(FolderPage);
    JarvisBox.Parent := FolderPage.Surface;
    JarvisBox.Left := 0;
    JarvisBox.Top := Y;
    JarvisBox.Width := FolderPage.SurfaceWidth;
    JarvisBox.Height := ScaleY(17);
    JarvisBox.Caption := CustomMessage('JarvisCheck');
    JarvisBox.Checked := True;
    JarvisBox.Font.Color := COrange;
  end;
end;

function NextButtonClick(CurPageID: Integer): Boolean;
begin
  Result := True;
  if CurPageID = FolderPage.ID then
    if FolderList.Items.Count = 0 then
    begin
      MsgBox(CustomMessage('FolderNone'), mbError, MB_OK);
      Result := False;
    end;
end;

function ReadStatus: Integer;
var Lines: TArrayOfString; I, P, N: Integer; L: String; Shown: Boolean;
begin
  Result := -999;
  Shown := False;
  if LoadStringsFromFile(StatusPath, Lines) then
    for I := GetArrayLength(Lines) - 1 downto 0 do
    begin
      L := Lines[I];
      if (Result = -999) and (Pos('EXIT|', L) = 1) then Result := StrToIntDef(Copy(L, 6, 20), -1);
      if Shown then Continue;
      if Pos('STEP ', L) = 1 then
      begin
        P := Pos('|', L);
        if P > 6 then
        begin
          N := StrToIntDef(Copy(L, 6, P - 6), 0);
          WizardForm.ProgressGauge.Position := N;
          WizardForm.StatusLabel.Caption := FmtMessage(CustomMessage('Step'), [IntToStr(N), Copy(L, P + 1, 200)]);
        end;
        Shown := True;
      end;
    end;
end;

function PsQuote(const S: String): String;
var R: String;
begin
  R := S;
  StringChangeEx(R, '''', '''''', True);
  Result := R;
end;

{ 'de' when the wizard runs in German, else 'en': the dashboard starts in the same language }
function UiLang: String;
begin
  if ActiveLanguage = 'german' then Result := 'de' else Result := 'en';
end;

procedure RunSetup;
var Params, Jarvis: String; Code, Rc, Ticks: Integer; Lines: TArrayOfString;
begin
  WizardForm.FilenameLabel.Caption := '';
  WizardForm.ProgressGauge.Min := 0;
  WizardForm.ProgressGauge.Max := 5;
  WizardForm.ProgressGauge.Position := 0;
  WizardForm.StatusLabel.Caption := CustomMessage('Starting');
  DeleteFile(StatusPath);
  { runs the script, then writes its exit code as an EXIT line (single quotes inside, no $ expansion by Inno) }
  Jarvis := '';
  if (JarvisStatic <> '') and (JarvisBox <> nil) and JarvisBox.Checked then Jarvis := JarvisStatic;
  Params := '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "$PID | Set-Content -LiteralPath ''' + StatusPath + '.pid''; & ''' +
    ExpandConstant('{app}\install-healthview.ps1') + ''' -FromWizard -StatusFile ''' + StatusPath + ''' -HealthFolder ''' + PsQuote(GetHealthFolder('')) +
    ''' -Lang ''' + UiLang + ''' -JarvisHud ''' + PsQuote(Jarvis) +
    '''; Add-Content -LiteralPath ''' + StatusPath + ''' (''EXIT|'' + $LASTEXITCODE)"';
  if not Exec(PsExe, Params, ExpandConstant('{app}'), SW_HIDE, ewNoWait, Rc) then
  begin
    SetupCode := -1;
    Exit;
  end;
  { poll the status file until the EXIT line appears (at most 1 hour) }
  Ticks := 0;
  Code := ReadStatus;
  while Code = -999 do
  begin
    Sleep(400);
    PumpMessages;
    Code := ReadStatus;
    Ticks := Ticks + 1;
    if Ticks > 9000 then Code := -2;
  end;
  { make sure no setup process lingers: end the script's process tree }
  if LoadStringsFromFile(StatusPath + '.pid', Lines) and (GetArrayLength(Lines) > 0) then
    Exec('taskkill.exe', '/PID ' + Trim(Lines[0]) + ' /T /F', '', SW_HIDE, ewWaitUntilTerminated, Rc);
  SetupCode := Code;
  WizardForm.ProgressGauge.Position := 5;
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then RunSetup;
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if CurPageID = wpFinished then
  begin
    if SetupCode = 0 then
      WizardForm.FinishedLabel.Caption := CustomMessage('FinishOk')
    else
      WizardForm.FinishedLabel.Caption := FmtMessage(CustomMessage('FinishFail'), [IntToStr(SetupCode), ExpandConstant('{app}\data\install.log')]);
  end;
end;

{ ---------- uninstaller in HUD colors ---------- }

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var Rc: Integer;
begin
  if CurUninstallStep = usUninstall then
  begin
    { stop the server first, otherwise Windows keeps its files locked }
    if FileExists(ExpandConstant('{app}\stop-healthview.ps1')) then
      Exec(PsExe, '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + ExpandConstant('{app}\stop-healthview.ps1') + '"', '', SW_HIDE, ewWaitUntilTerminated, Rc);
    { any other Python still running from the app folder keeps .venv\Scripts\python.exe locked: stop it, so the folder is fully removed }
    Exec(PsExe, '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "Get-Process python*,pythonw* -ErrorAction SilentlyContinue | Where-Object { $_.Path -like ''' + ExpandConstant('{app}') + '\*'' } | Stop-Process -Force -ErrorAction SilentlyContinue"', '', SW_HIDE, ewWaitUntilTerminated, Rc);
    DeleteFile(ExpandConstant('{userdesktop}\HealthView.lnk'));
    DeleteFile(ExpandConstant('{userprograms}\HealthView.lnk'));
    { same folders the installer used (Desktop may be redirected to OneDrive) }
    Exec(PsExe, '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "foreach ($f in ''Desktop'',''Programs'') { Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath($f)) ''HealthView.lnk'') -Force -ErrorAction SilentlyContinue }"', '', SW_HIDE, ewWaitUntilTerminated, Rc);
  end;
end;

procedure InitializeUninstallProgressForm;
begin
  ThemeFrame(UninstallProgressForm.Handle);
  UninstallProgressForm.Color := CBg;
  UninstallProgressForm.MainPanel.Color := CBg;
  UninstallProgressForm.InnerPage.Color := CBg;
  UninstallProgressForm.PageNameLabel.Font.Color := CCyan;
  UninstallProgressForm.PageDescriptionLabel.Font.Color := CText;
  UninstallProgressForm.StatusLabel.Font.Color := COrange;
end;
