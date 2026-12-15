module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
    screens: { sm: '600px', md: '768px', lg: '1024px' },
    extend: {
      colors: {
        canvas: '#F6F5F1', 'canvas-dark': '#131815',
        surface: '#FFFFFF', 'surface-dark': '#1C2420',
        ink: '#202820', 'ink-dark': '#EDF2EC',
        muted: '#4C5D53', 'muted-dark': '#BAC9BF',
        line: '#718278', 'line-dark': '#788C7F',
        primary: '#315C48', 'primary-dark': '#A8D4B6',
        'on-primary-dark': '#18281F',
        selected: '#E2EFE6', 'selected-dark': '#294136',
        danger: '#9C2929', 'danger-dark': '#FFB5AD',
      },
      borderRadius: { control: '12px', panel: '18px' },
      fontSize: {
        caption: ['12px', '18px'],
        label: ['14px', '20px'],
        body: ['16px', '25px'],
        section: ['20px', '28px'],
        title: ['28px', '36px'],
      },
    },
  },
}
