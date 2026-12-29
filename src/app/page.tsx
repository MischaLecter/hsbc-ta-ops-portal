import { Portal } from "@/components/Portal";
import { PortalErrorBoundary } from "@/components/PortalErrorBoundary";

export default function HomePage() {
  return (
    <PortalErrorBoundary>
      <Portal />
    </PortalErrorBoundary>
  );
}
