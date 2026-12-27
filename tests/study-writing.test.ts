import { expect, test } from "vitest"
import { studyParts, studyRequest } from "../lib/study-writing"

const study = {
  teaching: "Main idea",
  reasoning: "Reason",
  example: "Example",
  practice: "Action",
  discussion: "Questions",
}

test("the study request requires exactly five bounded strings and the retry is independent of schema support", () => {
  const format = studyRequest("en", "test").response_format
  expect(format?.type).toBe("json_schema")
  expect(format?.json_schema.strict).toBe(true)
  const schema = format?.json_schema.schema
  expect(schema?.additionalProperties).toBe(false)
  expect(schema?.required).toEqual(Object.keys(study))
  for (const name of Object.keys(study)) {
    expect(schema?.properties[name]).toEqual({
      type: "string",
      minLength: 1,
      maxLength: 1800,
    })
  }
  expect(studyRequest("fr", "test", true)).not.toHaveProperty("response_format")
})

test("invalid fields and arrays cannot pass the structured response check", () => {
  for (const invalid of [
    null,
    Object.values(study),
    { ...study, extra: "unexpected" },
    { ...study, example: undefined },
    { ...study, reasoning: " " },
    { ...study, discussion: ["question"] },
    { ...study, teaching: "x".repeat(1801) },
    { ...study, practice: undefined, action: "Wrong field" },
  ])
    expect(studyParts(JSON.stringify(invalid))).toBeNull()
  expect(() => studyParts(JSON.stringify(study) + ";")).toThrow(SyntaxError)
})

test("fallback still accepts complete numbered lines and previously supported array formatting", () => {
  const parts = Object.values(study)
  const lines = parts.map((text, i) => i + 1 + ". " + text)
  expect(studyParts(lines.join("\n"), true)).toEqual(parts)
  expect(studyParts(lines.slice(0, 4).join("\n"), true)).toBeNull()
  expect(studyParts(lines.reverse().join("\n"), true)).toBeNull()
  for (const suffix of [";", "];"])
    expect(studyParts(JSON.stringify(parts) + suffix, true)).toEqual(parts)
})
