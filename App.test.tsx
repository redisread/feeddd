import { expect, open, test } from "nsh/test";

test("renders feeddd shell", async () => {
  const app = await open("./App.tsx");
  expect(app.texts()).toContain("feeddd");
  expect(app.texts()).toContain("Calm, fast, local-first RSS reader.");
});
