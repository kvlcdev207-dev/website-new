import type { Metadata } from "next";
import SignInCard from "./SignInCard";

export const metadata: Metadata = {
  title: "Sign In | Kathmandu Valley Leo Club",
};

// The page itself runs on the server. It only reads where to send the
// person after login (?callbackUrl=...) and hands it to the card below.
export default function SignInPage({
  searchParams,
}: {
  searchParams: { callbackUrl?: string };
}) {
  // Only allow paths on our own site (like "/literature"), never another
  // website's address, so the link can't be used to send people elsewhere.
  const requested = searchParams.callbackUrl;
  const callbackUrl =
    requested && requested.startsWith("/") && !requested.startsWith("//")
      ? requested
      : "/";

  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-leo-gray/5 px-4 py-16">
      <SignInCard callbackUrl={callbackUrl} />
    </div>
  );
}
