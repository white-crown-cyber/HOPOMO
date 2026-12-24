import badge from '../../assets/brand/verified-badge.png'

export default function VerifiedBadge({ size = 18 }: { size?: number }) {
  return (
    <img src={badge} width={size} height={size} alt="Verified" title="Verified"
      style={{ display: 'inline-block', width: size, height: size, marginLeft: 4, verticalAlign: '-0.2em', flex: 'none' }} />
  )
}
