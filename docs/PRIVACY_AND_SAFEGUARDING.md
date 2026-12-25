# Privacy, Child Safeguarding & Data Governance
## St. Xavier's High School, Gamdi-Anand

Because this website serves a school community that includes minors, privacy and child safeguarding are built into both the software architecture and the administrative workflow.

---

## 1. Technical Safeguards Built Into This Application

1. **Approval-Before-Publication Gate:** Every photograph uploaded through `/admin` starts in `pending_approval` status and cannot be viewed publicly until a `content_admin` or `super_admin` explicitly reviews and approves it.
2. **Private Storage & Access Control:** `/api/media/:id` refuses public access (`403 Forbidden`) to any unpublished or unapproved media asset. Original full-resolution image downloads are disabled by default per album (`allowOriginalDownload = false`).
3. **Automatic EXIF & GPS Metadata Stripping:** Uploaded JPEG photographs have APP1 (EXIF/GPS/camera serial), APP13 (IPTC), and comment metadata stripped from public web derivatives before delivery.
4. **Strict Upload Validation:** Uploaded files are validated by binary magic bytes (JPEG, PNG, WebP only) and capped at 5 MB.
5. **Privacy-Enhanced YouTube Embeds:** Videos use `https://www.youtube-nocookie.com/embed/...` and load **only after a visitor clicks Play**, preventing unsolicited third-party tracking cookies on page load.
6. **Zero Ad Trackers & Zero Biometrics:** The site includes no advertising pixels, no behavioral analytics trackers, and strictly prohibits facial recognition or automated student identification.
7. **Verified Staff Privacy:** Staff educational qualifications and email addresses are hidden from the public API unless explicitly verified and approved by school administrators.

---

## 2. School Administration Responsibilities

Authorized school representatives remain responsible for compliance with applicable Indian privacy and child-protection laws (including the Digital Personal Data Protection Act, 2023 and applicable Gujarat school governance rules):

- **Parental / Guardian Consent:** Obtain written or institutional consent before publishing identifiable photographs or videos of minors.
- **No Names Beside Identifiable Student Photos:** Do not publish full student names, roll numbers, contact numbers, or home addresses beside identifiable event photographs unless specifically authorized in writing.
- **No Confidential Records on Public Notices:** Never upload examination mark sheets containing personal student data, fee defaulters, medical records, or internal disciplinary notices to the public Notices board.
- **Prompt Takedown Process:** If a parent, student, alumnus, or staff member requests removal of a photograph or record, an authorized administrator can immediately **Unpublish** or **Delete** the item from `/admin` → **Albums & Media** (actions are recorded in the Audit Log).
- **Account Hygiene:** Revoke `/admin` accounts promptly when staff members leave or change roles, and never share Super Administrator passwords.
