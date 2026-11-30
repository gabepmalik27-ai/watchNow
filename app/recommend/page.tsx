import { getRecommendArt } from "@/lib/recommendations";
import { RecommendClient } from "./recommend-client";

type RecommendPageProps = {
  searchParams: Promise<{ debug?: string | string[] }>;
};

export default async function RecommendPage({ searchParams }: RecommendPageProps) {
  const [{ debug }, art] = await Promise.all([searchParams, getRecommendArt()]);
  return <RecommendClient debug={debug === "1"} art={art} />;
}
