import './WizardProgress.css'

export default function WizardProgress({ current, total }: { current: number, total: number }) {
  return (
    <div className="wizard-progress" role="progressbar" aria-label="Wizard progress"
      aria-valuemin={1} aria-valuemax={total} aria-valuenow={current}>
      {Array.from({ length: total }, (_, index) => (
        <span key={index} className={index < current ? 'active' : ''} />
      ))}
    </div>
  )
}
