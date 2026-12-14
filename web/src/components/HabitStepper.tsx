import { Minus, Plus } from 'lucide-react'

interface HabitStepperProps {
  name: string
  count: number
  locked: boolean
  onDecrease: () => void
  onIncrease: () => void
}

export default function HabitStepper({ name, count, locked, onDecrease, onIncrease }: HabitStepperProps) {
  return (
    <span className="habit-stepper" onClick={event => event.stopPropagation()}>
      <button type="button" aria-label={`Decrease ${name}`} disabled={locked || count <= 0} onClick={onDecrease}>
        <Minus size={17} />
      </button>
      <button type="button" aria-label={`Increase ${name}`} disabled={locked} onClick={onIncrease}>
        <Plus size={17} />
      </button>
    </span>
  )
}
