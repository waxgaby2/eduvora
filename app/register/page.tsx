import { RegisterForm } from "../components/registration/form";
import { redirect } from "next/navigation";
import { createClient } from "../lib/supabase/server";


export default async function RegisterPage() {
   const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/dashboard");
  }

  return (
    <div className="flex flex-col py-20 min-h-screen text-[#1E293B] items-center bg-[#F8FAFC] px-4">

      {/* Header */}
      <h1 className="text-3xl lg:text-4xl font-bold">
        Create Your Ekomee Account
      </h1>

      <p className="mt-1 text-sm pt-3 pb-8 text-[#64748B]">
        Start creating and managing assessments in minutes.
      </p>
<RegisterForm />
    </div>
  );
}
