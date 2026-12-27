import type { Content, TDocumentDefinitions } from "pdfmake/interfaces"
import type { Language } from "./service"

type GuidePDF = {
  title: string
  label: string
  lang: Language
  church?: string
  date?: number
  sections: { heading: string; items: string[] }[]
}

const green = "#08664f"
const ink = "#142f28"
const muted = "#506b63"

export function guideDocument({
  title,
  label,
  church,
  date,
  lang,
  sections,
}: GuidePDF): TDocumentDefinitions {
  const details = [
    church,
    date !== undefined &&
      new Date(date).toLocaleDateString(lang, { dateStyle: "long" }),
  ]
    .filter(Boolean)
    .join("   ·   ")
  const content: Content[] = [
    {
      text: title,
      fontSize: 28,
      bold: true,
      color: ink,
      lineHeight: 1.1,
      margin: [0, 0, 0, 6],
    },
    ...(details ? [{ text: details, fontSize: 11, color: muted }] : []),
    {
      canvas: [
        {
          type: "line",
          x1: 0,
          x2: 48,
          y1: 16,
          y2: 16,
          lineWidth: 3,
          lineColor: green,
        },
      ],
      margin: [0, 0, 0, 6],
    },
  ]
  for (const [i, section] of sections.entries()) {
    content.push({
      text: String(i + 1).padStart(2, "0") + "    " + section.heading,
      headlineLevel: 1,
      bold: true,
      color: green,
      fontSize: 14,
      margin: [0, 14, 0, 5],
    })
    for (const item of section.items)
      content.push({ text: item, margin: [0, 0, 0, 5] })
  }
  return {
    info: { title, author: church || "AmenLingo", subject: label },
    pageSize: "A4",
    pageMargins: [50, 77, 50, 63],
    defaultStyle: { fontSize: 11.5, lineHeight: 1.34, color: ink },
    header: {
      margin: [50, 30, 50, 0],
      columns: [
        { text: "AmenLingo", bold: true, color: green, fontSize: 15 },
        {
          text: label.toLocaleUpperCase(lang),
          alignment: "right",
          fontSize: 9,
          characterSpacing: 1.2,
          color: muted,
          margin: [0, 4, 0, 0],
        },
      ],
    },
    footer: (current, total) => ({
      margin: [50, 0, 50, 0],
      stack: [
        {
          canvas: [
            {
              type: "line",
              x1: 0,
              x2: 495,
              y1: 0,
              y2: 0,
              lineWidth: 0.8,
              lineColor: "#c5d8d1",
            },
          ],
        },
        {
          columns: [
            { text: "AmenLingo   /   " + label, color: muted },
            {
              text: current + "   /   " + total,
              alignment: "right",
              color: green,
              bold: true,
            },
          ],
          fontSize: 9,
          margin: [0, 10, 0, 0],
        },
      ],
    }),
    pageBreakBefore: (node, context) =>
      node.headlineLevel === 1 &&
      context.getFollowingNodesOnPage().length === 0,
    content,
  }
}

export async function downloadGuide(data: GuidePDF) {
  const [{ default: pdf }, { default: fonts }] = await Promise.all([
    import("pdfmake/build/pdfmake"),
    import("pdfmake/build/vfs_fonts"),
  ])
  pdf.addVirtualFileSystem(fonts)
  const name =
    data.title
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80) || "AmenLingo"
  await pdf
    .createPdf(guideDocument(data))
    .download(name + "-" + data.lang + ".pdf")
}
