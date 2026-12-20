import { brand } from '../config/brand'

export default function Logo({ size = 32, label = false }: { size?: number; label?: boolean }) {
  return (
    <span className="logo">
      <img src={brand.logo} width={size} height={size} alt={label ? '' : brand.name} />
      {label && <strong>{brand.wordmark}</strong>}
    </span>
  )
}
