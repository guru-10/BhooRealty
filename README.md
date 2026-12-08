# BhooRealty

Sites Worker with D1 for profiles, property records, enquiries and site settings. R2 serves uploaded listing photos. Build with `node build.mjs`.

- The authorized owner signs in using the ChatGPT email configured in `OWNER_SETUP_EMAIL` and chooses Super admin setup.
- Admins and employees sign in with the email used to create their staff record. Buyers and property owners can self-register. Employees can onboard clients and submit properties for review. The owner can disable administrative access.
- Super Admin can mark properties active or sold out and suspend accounts. Admins retain listing management. All account roles require a name, sign-in email, mobile number, city and a role-specific profile answer before using the dashboard.
- Property enquiries are saved in D1 and open a prefilled WhatsApp chat to the business number in Website and plan settings. The buyer sends the message in WhatsApp.
- Private Sites access applies before application roles. Shared property URLs open for visitors granted access by Sites.
