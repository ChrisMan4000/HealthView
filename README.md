<div align="center">

<img src="docs/images/healthview-header.gif" alt="HealthView" width="920">

*A private health dashboard that runs only on your PC. Your lab reports, doctor letters and invoices become one HUD.*

<br>

<a href="docs/images/full/dashboard.png" title="Open the full-size picture"><img src="docs/images/dashboard.png" alt="HealthView dashboard (invented demo patient)" width="920"></a>

<br><br>

<a href="https://github.com/ChrisMan4000/HealthView/releases/latest/download/HealthView-Setup.exe"><img src="docs/images/install-button.svg" alt="Download the Windows installer" width="420"></a>

<sub>Windows 10/11. No admin rights. The installer is not code-signed, so SmartScreen may warn: click **More info**, then **Run anyway**.</sub>

</div>

> [!NOTE]
> Every picture here shows a randomly **invented demo patient**. The name, doctors, places, values and documents are all made up. No real health data is in this repository.

---

## 🤝 The honest part

I am **not a software developer**. HealthView was built together with an AI assistant (Claude), step by step, for my own health files. It works for me. It may break for you.

- It is **not a medical device**. It does not diagnose and it does not give treatment advice.
- Reference ranges and explanations are general information only. **Talk to your doctor about your results.**
- Reading PDFs and scans is never perfect. Always check important numbers against the original document.

## ✨ What you get

| | |
|---|---|
| 🔎 **Automatic scan** | Point HealthView at one or **several folders** (add more any time in Settings). It reads PDFs, photos, scans (OCR), Excel files (old and new), Word and Outlook files, text formats (CSV, JSON, XML, HTML and more), password-protected PDFs (with your saved passwords), smart-scale CSV exports and the Apple Health `export.zip`, including subfolders and ZIP archives. |
| 🧬 **Lab trends** | Every lab value over time, with its reference range, a plain-language note and a link to read more. |
| ⚠️ **Attention list** | Latest values outside the range, sorted by how far out they are. |
| 🩺 **Doctor report** | One printable A4 PDF for your next appointment: who you are, what is out of range, every current value, your diagnoses and your latest records. German or English. Built on your PC. |
| ⚖️ **Ranges for you** | Where a report prints no range, HealthView uses a typical range for **your sex and age** - haemoglobin, ferritin, iron, HDL, GGT, ALT, AST, creatinine and uric acid differ between men and women, PSA rises with age. A range on your own report always wins. |
| 🪣 **Smart scale** | Drop the CSV from your scale app (Withings, Renpho, Zepp Life, Beurer, Garmin Index, Eufy, Tanita, Omron) into the folder: weight, body fat, muscle, water, bone and BMI become trends like any lab value. |
| 🫀 **3D body map** | A transparent body with your findings pinned to the matching organs. |
| 🗓️ **Timeline** | All records on one time axis. Zoom, drag, click to open the document. |
| 🏥 **Providers and costs** | Which doctors, labs and clinics are in your files, and what the bills added up to. |
| 🏃 **Activity** | Steps, weight and heart rate from Apple Health. |
| 💬 **Chat box (optional)** | Ask questions about your own data. Uses your local **LM Studio** and **whatever model you chose there**. Nothing loaded? It starts a Gemma 4 for you. Nothing leaves your PC. |
| 🎭 **Demo mode** | No files yet? Click **DEMO** on the lock screen to explore with a freshly invented patient. Every click makes a new person: other name, age, doctors, lab values, conditions, documents, weight and activity. |
| 🔐 **PIN lock** | Without your PIN, nobody sees real data. |
| 🧩 **Only what you have** | A box only shows when there is data for it. No lab values, no lab box. |
| 📱 **Responsive** | Desktop, laptop, tablet and phone layouts. |

<div align="center">

<a href="docs/images/full/labs.png" title="Open the full-size picture"><img src="docs/images/labs.png" alt="Lab trends" width="760"></a>

<br><br>

<a href="docs/images/full/attention.png" title="Open the full-size picture"><img src="docs/images/attention.png" alt="Attention list" width="460"></a>&nbsp;&nbsp;<a href="docs/images/full/core.png" title="Open the full-size picture"><img src="docs/images/core.png" alt="Biometric core" width="360"></a>

<br><br>

<a href="docs/images/full/providers.png" title="Open the full-size picture"><img src="docs/images/providers.png" alt="Providers and costs" width="760"></a>

<br><br>

<a href="docs/images/full/phone.png" title="Open the full-size picture"><img src="docs/images/phone.png" alt="Phone layout" width="300"></a>

</div>

## 🧰 What you need

| Need | Why |
|---|---|
| Windows 10 or 11 | The installer and launcher are for Windows. |
| Internet during setup | The installer downloads Python and a few packages. |
| Your health files in one or more folders | PDFs, photos, scans, Excel, Apple Health `export.zip`. |
| *(optional)* [LM Studio](https://lmstudio.ai) + any chat model | Only for the chat box. |

## 🚀 Install

**Easy way**

1. Download **HealthView-Setup.exe** with the button at the top.
2. Double-click it. If SmartScreen warns, click **More info** > **Run anyway**.
3. Pick your health folder (add more folders if your files are spread out). The setup does the rest and shows its progress.
4. Double-click the **HealthView** icon on your desktop. Choose a 4-digit PIN the first time.

**Advanced way (git)**

```powershell
git clone https://github.com/ChrisMan4000/HealthView.git
cd HealthView
powershell -ExecutionPolicy Bypass -File .\install-healthview.ps1 -HealthFolder "C:\path\to\your\health\files"
```

## ⚙️ Optional parts

- **Chat box:** install LM Studio and download any chat model (Gemma 4 is a good start). HealthView uses the model you have loaded in LM Studio. If none is loaded, it starts the local server and loads one when you click the chat box. When you close the tab, it stops only what it started. Set `HV_LLM_MODEL` to force one model.
- **Zip passwords:** if your ZIP archives are protected, list the passwords in `healthview-config.json` (`zip_passwords`).
- **Sex, date of birth and height:** set them in **Settings > Profile**. Without them HealthView guesses from your documents, and the typical lab ranges fall back to the adult-male ones.
- **Smart scale:** export the CSV from your scale app and save it anywhere in your health folder, then scan again. German and English column names work, `;` or `,` separated, comma or dot decimals, kg or lb.

## 🌐 Privacy and safety

- The server listens on **127.0.0.1 only**. Other devices on your network cannot reach it.
- HealthView **only reads** your files. It never changes, moves or uploads them.
- No account, no cloud, no tracking.
- Real data sits behind a **PIN** (stored as a salted PBKDF2 hash).
- When you **close the browser tab**, HealthView stops its server and helpers by itself.
- Because of 127.0.0.1, a phone cannot open HealthView on your PC. The phone layout is for small windows and for a future opt-in network mode.

More in [PRIVACY.md](PRIVACY.md).

## 🛠️ Troubleshooting

- **Setup fails:** most often no internet. Run the installer again. The log is at `data\install.log` in the install folder (`%LOCALAPPDATA%\HealthView`).
- **Dashboard empty:** check your folders in Settings (gear icon). Scan again with the HealthView icon.
- **Chat says "starting local AI" for a long time:** open LM Studio once, make sure a chat model is downloaded, then try again.

## 🧹 Uninstall

Windows **Settings > Apps > HealthView > Uninstall**. This removes the program, its Python environment and its scan cache. **Your health files are never touched.**

## 🧪 Code quality

<img src="docs/images/desloppify-scorecard.png" alt="desloppify scorecard" width="560">

HealthView was cleaned up with [desloppify](https://github.com/peteromallet/desloppify), an open-source tool that scans a code base for dead code, duplication, unclear names, weak error handling and other quality problems, and gives it a score from 0 to 100. The strict score of this project went from **23.6 to 79.6** (review of 30 November 2026). The project has 335 automated tests (159 of them are in this repository) and a clean `mypy` check. The score is a rough guide to code quality, not a promise that the software has no bugs.

## 📜 License and thanks

- Code: **MIT**.
- 3D body model: **Z-Anatomy** (CC BY-SA), based on **BodyParts3D**.
- [three.js](https://threejs.org) (MIT), [Inno Setup](https://jrsoftware.org/isinfo.php), [LM Studio](https://lmstudio.ai), Gemma 4.
- The look follows my [IronMan J.A.R.V.I.S.](https://github.com/ChrisMan4000/IronMan-JARVIS) project.

---

## 🇩🇪 Auf Deutsch

**HealthView** ist ein privates Gesundheits-Dashboard, das **nur auf Ihrem PC** läuft. Laborbefunde, Arztbriefe und Rechnungen aus einem Ordner werden automatisch gelesen und als ein HUD gezeigt: Zeitachse, Laborverläufe, 3D-Körperkarte, Kosten.

- **Kein Medizinprodukt.** Keine Diagnose, keine Therapieempfehlung. Besprechen Sie Ihre Werte mit Ihrer Ärztin oder Ihrem Arzt.
- **Datenschutz:** Der Server hört nur auf 127.0.0.1. Es wird nichts hochgeladen. Dateien werden nur gelesen. Echte Daten sind per PIN geschützt. Beim Schließen des Browser-Tabs beendet sich alles von selbst.
- **Installation:** **HealthView-Setup.exe** laden, doppelklicken (SmartScreen: *Weitere Informationen* > *Trotzdem ausführen*), Gesundheitsordner wählen (mehrere möglich), fertig. Danach das Desktop-Symbol öffnen und beim ersten Start eine 4-stellige PIN wählen.
- **DEMO:** Noch keine Dateien? Auf dem Sperrbildschirm **DEMO** klicken. Es erscheint eine frei erfundene Beispielperson, bei jedem Klick eine andere: Name, Alter, Ärzte, Laborwerte, Diagnosen, Dokumente, Gewicht und Aktivität.
- **Chat-Box (optional):** mit lokalem LM Studio und dem Modell, das Sie dort gewählt haben. Ihre Fragen verlassen den PC nicht.
- **Deinstallation:** *Einstellungen > Apps > HealthView*. Ihre Gesundheitsdateien bleiben unberührt.
- **Arztbericht (PDF):** Das Dokument-Symbol oben erzeugt einen druckbaren A4-Bericht für den nächsten Termin: Stammdaten, Werte außerhalb des Bereichs (stärkste zuerst), alle aktuellen Laborwerte nach Körpersystem, Körperzusammensetzung, Diagnosen (ICD-10) und die letzten Unterlagen. Deutsch oder Englisch, je nach DE/EN-Schalter. Alles wird auf Ihrem PC erstellt.
- **Bereiche nach Geschlecht und Alter:** Steht auf Ihrem Befund ein Bereich, gilt dieser. Sonst nutzt HealthView einen typischen Bereich für Ihr Geschlecht und Alter (z. B. Hämoglobin, Ferritin, Eisen, HDL, GGT, ALT, AST, Kreatinin, Harnsäure; PSA steigt mit dem Alter). Geschlecht, Geburtsdatum und Größe in **Einstellungen > Profil** setzen.
- **Körperwaage:** CSV-Export Ihrer Waagen-App (Withings, Renpho, Zepp Life, Beurer, Garmin Index, Eufy, Tanita, Omron) in den Gesundheitsordner legen. Gewicht, Körperfett, Muskeln, Wasser, Knochen und BMI werden zu Verläufen.
- **Sprache:** Die Oberfläche ist auf Deutsch und Englisch. Die Taste **DE / EN** oben (neben dem Schloss) wechselt die Sprache.
