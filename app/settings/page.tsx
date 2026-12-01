import type { Metadata } from "next";
import { SettingsClient } from "./settings-client";

export const metadata: Metadata = {
  title: "Settings · WatchNow",
};

// middleware.ts sends signed-out visitors to /login?next=/settings.
export default function SettingsPage() {
  return <SettingsClient />;
}
