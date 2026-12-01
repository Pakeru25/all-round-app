import { redirect } from "next/navigation";
import { getSessionState, loginPathForState } from "@/lib/auth/session";

export default async function Home() {
  const state = await getSessionState();
  redirect(state.status === "ok" ? "/dashboard" : loginPathForState(state));
}
