import { formatTripData } from "@/utils/formatTripData";
import { collectItineraries } from "./otpGraphql";

const rawOtpGraphqlUrl = process.env.NEXT_PUBLIC_OTP_GRAPHQL_URL;
if (!rawOtpGraphqlUrl) {
  throw new Error(
    "NEXT_PUBLIC_OTP_GRAPHQL_URL environment variable is not configured"
  );
}
const OTP_GRAPHQL_URL: string = rawOtpGraphqlUrl;

// Fetch transit and optional short walk itineraries from OTP2 and format the shortest route.
export async function fetchTransitData(
  fromPlace: string,
  toPlace: string,
  allowedModes?: string[],
  maxWalkDistance?: number
): Promise<any> {
  const allData = await collectItineraries(OTP_GRAPHQL_URL, {
    fromPlace,
    toPlace,
    allowedModes,
    maxWalkDistance,
    when: new Date(),
  });

  return formatTripData(allData);
}
