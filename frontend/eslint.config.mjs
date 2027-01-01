import nextVitals from 'eslint-config-next/core-web-vitals'

const config = [
  { ignores: ['.next/**', 'node_modules/**'] },
  ...nextVitals,
  { rules: { '@next/next/no-img-element': 'off', 'react-hooks/set-state-in-effect': 'warn', 'react-hooks/purity': 'warn' } },
]
export default config
