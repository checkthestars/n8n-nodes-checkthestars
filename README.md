# n8n-nodes-checkthestars

This is an n8n community node for [CheckTheStars](https://www.checkthestars.com), the customer review platform.
Get your reviews the moment they are posted, reply to them, and send review invitations from your workflows.

[Installation](#installation) · [Operations](#operations) · [Credentials](#credentials) · [Compatibility](#compatibility) · [Resources](#resources)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n
community nodes documentation, and use the package name `n8n-nodes-checkthestars`.

## Operations

**CheckTheStars Trigger** starts a workflow instantly when:

- a customer posts a review (New Review)
- a customer edits a review (Updated Review)
- your team replies to a review (New Reply)

You can keep only some stars, for example 1 and 2 stars to answer unhappy customers fast. Each delivery is
signed by CheckTheStars and checked by the node.

**CheckTheStars** node:

- Review: Get, Get Many (filter by stars and date), Reply
- Review Invitation: Send. It follows the rules of your dashboard (delay, quiet hours, one invitation per order).
  The output says if the invitation was `scheduled` or `skipped`, and why.

The node can also be used as a tool by an AI agent.

Paying never changes a score, hides or moves a review.

## Credentials

1. In your CheckTheStars business dashboard, open **Integrations** → **API keys** and create a key.
2. In n8n, create a **CheckTheStars API** credential and paste the key (it starts with `cts_`).

One key gives access to one company.

## Compatibility

Built with `@n8n/node-cli` for n8n 1.x and later.

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [CheckTheStars API documentation](https://www.checkthestars.com/developers)
- Help: info@checkthestars.com
