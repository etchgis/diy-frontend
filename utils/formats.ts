// Convert timestamps to readable times
export const formatTime = (timestamp: number): string => {
  const date = new Date(timestamp);
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const ampm = hours >= 12 ? "PM" : "AM";
  const formattedHours = hours % 12 || 12; // Convert 24-hour to 12-hour format
  const formattedMinutes = minutes < 10 ? `0${minutes}` : minutes;
  return `${formattedHours}:${formattedMinutes} ${ampm}`;
};

// Time of a trip, with the weekday first when it is not today, for example "Fri 5:00 AM".
// The no-break space keeps "5:00 AM" together when a narrow column wraps after the weekday.
export const formatTimeWithDay = (timestamp: number, now: Date = new Date()): string => {
  const date = new Date(timestamp);
  const time = formatTime(timestamp).replace(" ", "\u00a0");
  return date.toDateString() === now.toDateString()
    ? time
    : `${date.toLocaleDateString("en-US", { weekday: "short" })} ${time}`;
};

// Calculate travel time
export const formatDuration = (durationInSeconds: number): string => {
  const hours = Math.floor(durationInSeconds / 3600);
  const minutes = Math.floor((durationInSeconds % 3600) / 60);
  return `${hours > 0 ? `${hours} hr ` : ""}${minutes} min`;
};