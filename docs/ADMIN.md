# Administrator guide

1. Sign in with the bootstrap Google address. Use Settings from the profile icon. Fill in company, timezone, branding and contact fields. Use a PNG, JPEG or WebP up to 60 KB. Save each step. An empty owner email permits incomplete setup.
2. Enter the owner's authorized Google address and business contact details. Confirm the address before first sign-in. Once the Google subject binds, identity replacement requires a reviewed recovery procedure. Do not transfer an account by editing its database row.
3. Each person connects their own Google account under My profile. Sending requires its own authorization. Use the next batch button to continue imports. Use a dedicated test account first. Revocation may require reconnecting other grants from the same Google project.
4. Create meetings, tasks and related notes from the dashboard. Calendar entry fields use device local time and the agenda shows company time. Private meetings expose only time blocks. Use Related activity to link tasks, drafts and comments to saved records. Documents require saving the record before uploading versions.
5. To import a WhatsApp export, open Messages and choose a UTF-8 text file with at most 200 messages and 100 KB. Use only Dubai-time exports in the supported date format. Verify the preview, date order, audience and chat label. Reuse the same label and scope to deduplicate reimports. Media files are not fetched.
6. Review AI output against the original before approval. Only shared notes can currently be submitted from the UI. Approved records are shared. Snoozing removes items from pending counts and leaves them accessible under Review. It does not schedule automatic resurfacing. Draft approval never sends.
7. To send, open an existing draft, verify the saved version, account, recipient and content and use the explicit send confirmation. If delivery is uncertain, inspect the provider's sent records before reconciliation. Do not duplicate the draft to bypass the lock.
8. Enable push only after organizational approval. Use the device subscription and test buttons from your own profile. Delivery is not guaranteed. Sign out from Settings when finished.

## Record access and scheduling

Access changes apply to one record and its file versions. Open a confidential or private item you authored to grant the other user read access or revoke it. Linked items have their own independent visibility. Revocation prevents subsequent downloads and does not erase previously downloaded copies.

For meetings and dated tasks, choose daily or weekly repetition and 2 to 26 occurrences. The series uses fixed Dubai intervals. A conflict rolls back the entire meeting series. Each saved occurrence can be edited separately. The report link on Home shows authorized upcoming deadlines, overdue items, meetings and approved briefings for one or seven days. Lists are capped at 40 items per group and 20 briefings.

## Notification icon

For the local OneSignal app, choose Select image under Default icon URL and upload public/onesignal-icon.png (256 x 256). Localhost cannot serve a public HTTPS image. When deployed with a public HTTPS BASE_URL, Chrome and Firefox notification payloads use the hosted /onesignal-icon.png. The same gold building appears in the browser tab and installable app.
