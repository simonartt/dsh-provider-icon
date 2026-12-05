/**
 * Host half of the dsh-provider-icon bundle.
 *
 * The capability lives entirely in the browser half (`client.js`), which
 * registers into the composer's `conversation.input.model.label` slot. This
 * module exists so the bundle has a mountable plugin row: client modules are
 * collected from mounted rows, so the row being present is what makes the
 * Web GUI load `client.js`.
 */
export function apply() {}
