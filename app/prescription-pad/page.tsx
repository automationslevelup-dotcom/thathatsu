import type { Metadata } from "next";
import { PrescriptionPad } from "../components/prescription/PrescriptionModule";

export const metadata: Metadata = {
  title: "Prescription Pad — Tathastu Jyotishalaya",
  robots: { index: false, follow: false },
};

export default function PrescriptionPadPage() {
  return <PrescriptionPad />;
}
