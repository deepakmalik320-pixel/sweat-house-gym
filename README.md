# The Sweat House: gym software

Gym ka poora kaam ek jagah: naya member, renewal, pause, exit, bill, payment, roz ki entry aur reports.
MacBook aur phone dono par chalta hai. Internet na ho tab bhi chalta hai.

| | |
|---|---|
| **App** | https://deepakmalik320-pixel.github.io/sweat-house-gym/ |
| **Sample data ke saath** | https://deepakmalik320-pixel.github.io/sweat-house-gym/?demo |

## Website chalu karna (sirf ek baar)

1. Is page par **Settings > General**, sabse neeche **Danger Zone > Change visibility > Public**. Yahan sirf software hai, kisi member ka data nahi.
2. **Settings > Pages > Branch**: `main` aur `/ (root)` chuno, **Save** dabao. Ek-do minute mein app upar wale address par khul jayega.
3. MacBook par **Chrome** mein kholo. Address bar mein Install ka icon dabao to app ki tarah khulega.

## Phone aur MacBook par same data

Data ek alag **private** repository `sweat-house-gym-data` mein save hota hai. Use kabhi Public mat karna.

1. MacBook par app kholo: **Settings > Phone and MacBook together > Open GitHub key page**.
2. GitHub par **Only select repositories** mein `sweat-house-gym-data` chuno, **Generate token** dabao aur key copy karo.
3. Key app mein paste karo, **Connect** dabao.
4. **Copy connection code** dabao. Phone par app kholo, **I already use this app on another device** dabao aur code paste karo.

iPhone par pehle Share > **Add to Home Screen** karo, phir usi icon se app khol kar code paste karo.
Key aur connection code password jaise hain. Kisi ko mat bhejna.
Key ek saal chalti hai. Uske baad nayi key banao aur app mein **Use a new key** dabao.

## Kya-kya hai

- **Naya member**: details, photo, plan, bill aur payment ek hi page par. Member number khud banta hai.
- **Renewal**: jaldi renew kare to naya plan purane ke khatam hone ke agle din se. Beech mein plan badle to bache hue din ka paisa kat jata hai.
- **Pause**: jitne din pause, last day utne din aage. Pehle wapas aaye to sirf asli din gine jaate hain.
- **Exit**: bache hue din, baaki fees aur wapas dene wala paisa khud nikalta hai. Exit slip banti hai.
- **Bill**: bina GST, GST (CGST + SGST) ya composition. Part payment, UPI QR, receipt, credit note, cancel, print, PDF, WhatsApp.
- **Check in**: number, mobile ya naam likho, Enter dabao. Membership khatam ya pause ho to turant dikhta hai.
- **Home**: kiska plan khatam ho raha hai, kiski fees baaki hai, kaun kai din se nahi aaya.
- **Aur bhi**: enquiry, kharcha, din ka hisaab, GST report, Excel files, member card, joining form, owner PIN.

## Data kahan rehta hai

Aapke browser mein, aur sync chalu karne ke baad aapki private repository mein. Aur kahin nahi.
Sync chalu na ho to **Settings > Backup** se har hafte file download karke rakho.

## Code mein badlav

Koi build step nahi hai: files seedhe browser mein chalti hain.

- `npm test` se hisaab-kitaab ke tests chalte hain (Node 20 ya upar).
- Naya version dene ke liye `sw.js` mein `VERSION` badlo, warna purana version hi khulta rahega.

Fonts: Mukta aur Anton (SIL Open Font License, `fonts/` mein). QR code: uqr (MIT, `js/vendor/` mein).
