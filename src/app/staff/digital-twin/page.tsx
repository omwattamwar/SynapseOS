import DigitalTwinClient from "@/components/digital-twin/DigitalTwinClient";

export const metadata = {
  title: 'Digital Twin - SynapseOS',
};

export default function AdminDigitalTwin() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold leading-7 text-slate-900 dark:text-white sm:truncate sm:text-3xl sm:tracking-tight">
          Campus Digital Twin
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Real-time spatial visualization of infrastructure health and active issues.
        </p>
      </div>
      <DigitalTwinClient />
    </div>
  );
}
