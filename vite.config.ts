import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    rolldownOptions: {
      input: ["index.html", "app.html", "docs.html"],
      output: {
        // Libraries change less often than the app, so they get cacheable files of their own.
        codeSplitting: {
          groups: [
            { name: "three-core", test: /three\.core/, priority: 2 },
            { name: "three", test: /node_modules\/three\// },
            { name: "react", test: /node_modules\/(react|react-dom|scheduler)\// },
            { name: "motion", test: /node_modules\/(gsap|@gsap|motion|framer-motion|motion-dom|motion-utils|lenis)\// },
          ],
        },
      },
    },
  },
});
