import type { TaskConfig } from 'payload'

export const monitorTask: TaskConfig<{ input: { ruleId: string }; output: { checked: boolean } }> = {
  slug: 'monitor-rule',
  inputSchema: [{ name: 'ruleId', type: 'text', required: true }],
  outputSchema: [{ name: 'checked', type: 'checkbox' }],
  concurrency: { key: ({ input }) => `monitor:${input.ruleId}`, exclusive: true },
  retries: 0,
  handler: async ({ input, req }) => {
    const { monitorRule } = await import('../lib/monitor-service')
    await monitorRule(req.payload, input.ruleId)
    return { output: { checked: true } }
  },
}
