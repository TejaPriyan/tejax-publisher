import "./globals.css";
export const metadata = { title: "TEJAX Autonomous Publisher" };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
