import { LoadingSpinner } from "@/components/loading-spinner";

export default function Loading() {
  return (
    <LoadingSpinner
      variant="page"
      size="lg"
      label="Loading MotorBay..."
      description="Preparing verified vehicles and dealership data."
    />
  );
}
