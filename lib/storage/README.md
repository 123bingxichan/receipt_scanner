# Storage

Receipt photos sit behind one small adapter (`StorageAdapter`): `save`, `read` and `remove`.

- `local`: a folder on this computer (`.uploads/`). The default.
- `supabase`: a private Supabase Storage bucket, reached only from the server. Always used on Vercel.

A photo's key is `<user id>/<random>.jpg`. Keys never go to the browser: photos are served by
`/api/receipts/:id/image`, after checking who is asking.
