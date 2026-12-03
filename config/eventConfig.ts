import seatMatrixData from "./seatMatrix.json";
import type { SeatMatrixConfig } from "@/types";

export const DEFAULT_EVENT_SLUG = "kavyam-manhar-seth-2026";

export const DEFAULT_EVENT_CONFIG = {
  slug: DEFAULT_EVENT_SLUG,
  title: "Funkaar Presents: Kavyam — An Evening with Manhar Seth",
  subtitle:
    "Poetry, Stand-Up & Storytelling Live at Vivekanand Auditorium MIT-WPU Kothrud Pune",
  performerName: "Manhar Seth",
  performerTitle: "Poet, Comedian & Storyteller",
  performerBio:
    "Known for his razor-sharp wit, heartfelt Hindi-Urdu poetry, and unforgettable crowd interactions, Manhar Seth brings an intimate evening of laughter, verse, and raw storytelling to the stage. From viral spoken-word pieces to sold-out auditorium tours across India, experience his signature blend of humour and emotion live.",
  organizerName: "Funkaar",
  organizerTagline: "The Art & Creativity Club",
  aboutClub:
    "We aim to be a hub of creativity and innovation, where artists are free to explore new creative horizons, challenging conventions or pushing boundaries in their various art forms. We aim to create a dynamic and inclusive community that celebrates the richness of artistic expression, promoting meaningful connections between artists from all backgrounds through diversity, cooperation and interdisciplinary approaches.",
  venueName: "Vivekanand Auditorium MIT-WPU Kothrud Pune",
  venueAddress: "Vivekanand Auditorium MIT-WPU Kothrud Pune",
  eventDateIso: "2027-01-20T18:30:00+05:30",
  doorsOpenTime: "5:45 PM IST",
  showStartTime: "6:30 PM IST",
  earlyBirdCutoffIso: null as string | null,
  earlyBirdLimit: 200,
  earlyBirdPrice: 400,
  maxSeatsPerBooking: 6,
  seatLockDurationSeconds: 480, // 8 minutes
  convenienceFeePerSeat: 0,
  bookingsOpen: true,
  contactEmail: "funkaar.official@mitwpu.edu.in",
  contactPhone: "+91 63771 32944",
  socials: {
    instagram: "https://instagram.com/funkaar.club",
    youtube: "https://youtube.com/@funkaar",
    twitter: "https://x.com/funkaar_club",
  },
} as const;

export const SEAT_MATRIX_CONFIG = seatMatrixData as SeatMatrixConfig;
