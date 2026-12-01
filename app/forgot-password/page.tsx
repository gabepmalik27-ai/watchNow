import type { Metadata } from "next";
import { ForgotPasswordClient } from "./forgot-password-client";

export const metadata: Metadata = {
  title: "Reset your password · WatchNow",
};

type ForgotPasswordPageProps = {
  searchParams: Promise<{ expired?: string | string[] }>;
};

export default async function ForgotPasswordPage({ searchParams }: ForgotPasswordPageProps) {
  const { expired } = await searchParams;
  return <ForgotPasswordClient expired={expired !== undefined} />;
}
