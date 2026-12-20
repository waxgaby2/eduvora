"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/app/lib/supabase/admin";
import { createClient } from "@/app/lib/supabase/server";

const fail = (error: string) => ({ success: false as const, error });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Writes the one-time permission the database requires, changes the login, then removes the permission
async function setLoginEmail(id: string, email: string) {
  await supabaseAdmin.from("email_change_permits").upsert({
    user_id: id,
    new_email: email,
    expires_at: new Date(Date.now() + 30_000).toISOString(),
  });
  const { error } = await supabaseAdmin.auth.admin.updateUserById(id, { email, email_confirm: true });
  await supabaseAdmin.from("email_change_permits").delete().eq("user_id", id);
  return error;
}

// Only the school that owns a student or teacher can change their login email.
// The database refuses every other attempt, including the person's own.
export async function changeAccountEmail(input: { kind: "student" | "teacher"; id: string; email: string }) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return fail("Please log in again.");
    const { data: school } = await supabase.from("schools").select("id").eq("id", user.id).maybeSingle();
    if (!school) return fail("You are not allowed to do that.");

    if (!UUID.test(input.id) || !["student", "teacher"].includes(input.kind)) return fail("Account not found.");
    const table = input.kind === "student" ? "students" : "teachers";
    const email = String(input.email ?? "").trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Enter a valid email address.");

    // Ownership: the row must belong to this school
    const { data: account, error: accountError } = await supabase
      .from(table)
      .select("id, email")
      .eq("id", input.id)
      .eq("school_id", school.id)
      .maybeSingle();
    if (accountError) return fail("Could not check the account. Please try again.");
    if (!account) return fail("Account not found.");
    const oldEmail = String(account.email ?? "").toLowerCase();
    if (oldEmail === email) return fail("That is already their email.");

    const authError = await setLoginEmail(input.id, email);
    if (authError) {
      console.error("Email change failed", authError.message);
      return fail(
        authError.code === "email_exists"
          ? "That email is already used by another account."
          : "Could not change the email. Nothing was changed."
      );
    }

    const { error: tableError } = await supabaseAdmin.from(table).update({ email }).eq("id", input.id);
    if (tableError) {
      console.error("Record email update failed", tableError);
      // Put the login back so the two never disagree
      if (oldEmail) await setLoginEmail(input.id, oldEmail);
      return fail("Could not change the email. Nothing was changed.");
    }

    revalidatePath("/dashboard/students", "layout");
    revalidatePath("/dashboard/teachers", "layout");
    return { success: true as const };
  } catch (error) {
    console.error("changeAccountEmail failed", error);
    return fail("Something went wrong. Please try again.");
  }
}
