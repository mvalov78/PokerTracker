const nextJest = require("next/jest");

const createJestConfig = nextJest({
  // Provide the path to your Next.js app to load next.config.js and .env files
  dir: "./",
});

// Add any custom config to be passed to Jest
const customJestConfig = {
  setupFilesAfterEnv: ["<rootDir>/jest.setup.js"],
  moduleNameMapper: {
    // Handle module aliases (this will be automatically configured for you based on your tsconfig.json paths)
    "^@/(.*)$": "<rootDir>/src/$1",
  },
  testEnvironment: "jest-environment-jsdom",
  collectCoverageFrom: [
    "src/**/*.{js,jsx,ts,tsx}",
    "!src/**/*.d.ts",
    "!src/app/layout.tsx",
    "!src/app/globals.css",
  ],
  testPathIgnorePatterns: [
    "<rootDir>/.next/",
    "<rootDir>/node_modules/",
    "<rootDir>/src/__tests__/global.d.ts",
    "<rootDir>/src/__tests__/mocks/",
    "<rootDir>/src/__tests__/utils/testHelpers.ts",
    "<rootDir>/mvalovpokertracker/",
  ],
  testMatch: [
    "**/__tests__/**/*.(test|spec).(ts|tsx|js|jsx)",
    "!**/__tests__/utils/testHelpers.ts",
    "!**/__tests__/mocks/**",
  ],
  transform: {
    "^.+\\.(js|jsx|ts|tsx)$": ["babel-jest", { presets: ["next/babel"] }],
  },
};

const PDFKIT_PACKAGES =
  "geist|pdfkit|fontkit|linebreak|png-js|jpeg-exif|unicode-properties|unicode-trie|dfa|clone|brotli|restructure|tiny-inflate";

// createJestConfig is exported this way to ensure that next/jest can load the Next.js config which is async
module.exports = async () => {
  const config = await createJestConfig(customJestConfig)();
  config.transformIgnorePatterns = [
    `/node_modules/(?!.pnpm)(?!(${PDFKIT_PACKAGES})/)`,
    `/node_modules/.pnpm/(?!(${PDFKIT_PACKAGES})@)`,
    "^.+\\.module\\.(css|sass|scss)$",
  ];
  return config;
};
