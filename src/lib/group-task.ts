type ReviewDetails = {
  kind: string
  groupFormat: string
  capacity: number
  taskBrief?: string
}

export function qualifiesForGroupReview(details: ReviewDetails): boolean {
  return details.kind === 'micro_task' && details.groupFormat === 'group'
    && details.capacity >= 2 && Boolean(details.taskBrief?.trim())
}
