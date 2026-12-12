// Every piece of text the user sees lives here, so Arabic (RTL) can be added later
// by adding a second object with the same keys.

export const en = {
  appName: 'Our Hub',
  loading: 'Loading…',
  login: {
    whoAreYou: 'Who are you?',
    enterPin: (name: string) => `Hi ${name}, enter your PIN`,
    back: 'Back',
    wrongPin: 'Wrong PIN, try again',
    locked: 'Too many tries. Wait 15 minutes and try again.',
    offline: "Can't reach the server. Check your internet.",
    notConfigured: 'The app is not connected to its server yet.',
    delete: 'Delete',
    enter: 'Enter',
  },
  home: {
    hello: (name: string) => `Hi ${name} 💗`,
    loggedIn: "You're in! More things are coming here soon.",
    installTip: 'Tip: in Safari tap Share → Add to Home Screen to get the app icon.',
  },
  tabs: {
    home: 'Home',
    us: 'Us',
    money: 'Money',
    read: 'Read',
    watch: 'Watch',
    todo: 'To-do',
    her: 'Her',
  },
  comingSoon: 'Coming soon ✨',
  logout: 'Log out',
  sessionExpired: 'Please log in again.',
}

export const t = en
