module.exports = {
  content: ["./src/**/*.astro", "./static/**/*.js"],
  corePlugins: { preflight: false },
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--system-font)"],
        mono: ["var(--data-font)"],
      },
      colors: {
        planner: {
          text: "var(--text)",
        },
      },
    },
  },
};
