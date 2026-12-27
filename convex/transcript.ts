import type { MutationCtx } from "./_generated/server"
import type { Id } from "./_generated/dataModel"
import { searchable } from "../lib/companion"

export async function retainTranslation(
  ctx: MutationCtx,
  roomId: Id<"rooms">,
  sequence: number,
  lang: "fr" | "es",
  text: string
) {
  const line = await ctx.db
    .query("transcript")
    .withIndex("by_room_sequence", (q) =>
      q.eq("roomId", roomId).eq("sequence", sequence)
    )
    .unique()
  if (!line) return
  const update = { ...line, [lang]: text }
  await ctx.db.patch(line._id, { [lang]: text, search: searchable(update) })
}
