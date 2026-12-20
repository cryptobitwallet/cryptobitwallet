import { createClient } from "@supabase/supabase-js";
const admin = "d7c8c6d5-6bc1-41b9-936d-979469d277b7";
export async function onRequestPost({ request, env }, client = createClient) {
  const reply = (status, message) =>
    Response.json(
      { message },
      { status, headers: { "Cache-Control": "no-store" } },
    );
  if (request.headers.get("Origin") !== new URL(request.url).origin)
    return reply(403, "Invalid origin");
  const token = request.headers
    .get("Authorization")
    ?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return reply(401, "Sign in again");
  if (!env.SUPABASE_SECRET_KEY)
    return reply(503, "Configure the server secret in Cloudflare first.");
  const db = client(
    "https://eltpdhttdrwpeajncvtq.supabase.co",
    env.SUPABASE_SECRET_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data, error } = await db.auth.getUser(token);
  if (error || data.user?.id !== admin)
    return reply(403, "Administrator required");
  const { uid, action, confirm, email } =
    (await request.json().catch(() => null)) ?? {};
  if (action === "invite") {
    if (
      typeof email !== "string" ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    )
      return reply(400, "Enter a valid staff email.");
    const invitation = await db.auth.admin.inviteUserByEmail(email, {
      redirectTo: "https://cryptobitwallet.pages.dev/staff",
    });
    const person = invitation.data?.user;
    if (
      invitation.error ||
      !person?.id ||
      !person.invited_at ||
      person.id === admin ||
      person.email?.toLowerCase() !== email.toLowerCase() ||
      person.email_confirmed_at
    )
      return reply(
        409,
        "Could not invite this address. For a registered user, grant staff access in the directory. Otherwise check Supabase email delivery.",
      );
    const saved = await db.from("support_staff").insert({ uid: person.id });
    if (saved.error)
      return reply(
        409,
        "Invitation sent, but staff access was not saved. Check the directory after email confirmation.",
      );
    return reply(
      200,
      "Invitation sent. Assign customers after the staff member confirms their email.",
    );
  }
  if (
    typeof uid !== "string" ||
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(uid) ||
    uid === admin ||
    !["delete", "suspend", "restore"].includes(action)
  )
    return reply(400, "Invalid account or action");
  const api = db.auth.admin;
  if (action === "delete") {
    const user = await api.getUserById(uid);
    if (!user.data?.user?.email || confirm !== user.data.user.email)
      return reply(400, "Confirmation does not match");
  }
  const result =
    action === "delete"
      ? await api.deleteUser(uid)
      : await api.updateUserById(uid, {
          ban_duration: action === "restore" ? "none" : "876000h",
        });
  return result.error
    ? reply(409, "Account change failed. Check Supabase Auth logs.")
    : reply(200, "Account updated");
}
