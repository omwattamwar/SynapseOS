export function PageHeader({ title, subtitle, action }: { title: string, subtitle?: string, action?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <h1 className="text-[30px] font-bold text-slate-900 dark:text-slate-50 leading-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-[14px] text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {action && (
        <div className="flex-shrink-0">
          {action}
        </div>
      )}
    </div>
  )
}

