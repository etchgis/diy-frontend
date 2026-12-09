import { formatTripData } from "@/utils/formatTripData";
import { fetchOtpItineraries, fetchOtpWalkItinerary } from "./otpGraphql";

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
  const now = new Date();
  const requestOptions = {
    fromPlace,
    toPlace,
    allowedModes,
    maxWalkDistance,
    when: now,
  };

  const itineraries = await fetchOtpItineraries(OTP_GRAPHQL_URL, requestOptions);
  const allData: any[] = [...itineraries];

  // Fetch a walk-only itinerary and include it when it takes under 20 minutes.
  const walkAllowed = !allowedModes || allowedModes.includes("WALK");
  let walkItinerary = null;
  if (walkAllowed) {
    walkItinerary = await fetchOtpWalkItinerary(OTP_GRAPHQL_URL, requestOptions);
    if (walkItinerary && walkItinerary.duration < 1200) {
      allData.push(walkItinerary);
    }
  }

  if (itineraries.length === 0 && !walkItinerary) {
    throw new Error("There is currently no good trip for this destination.");
  }

  return formatTripData(allData);
}
