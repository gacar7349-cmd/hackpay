import { Random } from "../core/random.js";

export type TicketPriority = "P1" | "P2" | "P3" | "P4";
export type TicketStatus =
  "open" | "triaged" | "in_progress" | "waiting" | "resolved" | "closed";

export interface TicketHistoryEntry {
  at: number;
  actor: string;
  action: string;
}

export interface SupportTicket {
  ticketId: string;
  title: string;
  category: "technical" | "security" | "maintenance" | "billing";
  priority: TicketPriority;
  status: TicketStatus;
  reporter: string;
  assignee?: string;
  serviceId?: string;
  correlationId?: string;
  createdAt: number;
  updatedAt: number;
  history: TicketHistoryEntry[];
}

export class SupportTicketService {
  private readonly tickets = new Map<string, SupportTicket>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  create(
    input: Omit<
      SupportTicket,
      "ticketId" | "status" | "createdAt" | "updatedAt" | "history"
    >,
  ): SupportTicket {
    const at = this.now();
    const ticket: SupportTicket = {
      ...input,
      ticketId: `tkt_${Random.id(12)}`,
      status: "open",
      createdAt: at,
      updatedAt: at,
      history: [{ at, actor: input.reporter, action: "created" }],
    };
    this.tickets.set(ticket.ticketId, ticket);
    return cloneTicket(ticket);
  }

  createFromSecurityAlert(
    alertId: string,
    serviceId: string,
    correlationId?: string,
  ): SupportTicket {
    return this.create({
      title: `Security alert ${alertId} requires review`,
      category: "security",
      priority: "P2",
      reporter: "security-automation",
      serviceId,
      correlationId,
    });
  }

  assign(ticketId: string, employeeId: string, actor: string): SupportTicket {
    const ticket = this.require(ticketId);
    ticket.assignee = employeeId;
    return this.append(ticket, actor, `assigned:${employeeId}`);
  }

  transition(
    ticketId: string,
    status: TicketStatus,
    actor: string,
  ): SupportTicket {
    const ticket = this.require(ticketId);
    ticket.status = status;
    return this.append(ticket, actor, `status:${status}`);
  }

  list(): SupportTicket[] {
    return [...this.tickets.values()].map(cloneTicket);
  }

  get(ticketId: string): SupportTicket | undefined {
    const ticket = this.tickets.get(ticketId);
    return ticket ? cloneTicket(ticket) : undefined;
  }

  exportState(): SupportTicket[] {
    return this.list();
  }

  restoreState(tickets: SupportTicket[]): void {
    this.tickets.clear();
    for (const ticket of tickets.slice(-250)) {
      if (ticket.ticketId && ticket.reporter && Array.isArray(ticket.history)) {
        this.tickets.set(ticket.ticketId, cloneTicket(ticket));
      }
    }
  }

  private require(ticketId: string): SupportTicket {
    const ticket = this.tickets.get(ticketId);
    if (!ticket) throw new Error(`Unknown support ticket: ${ticketId}`);
    return ticket;
  }

  private append(
    ticket: SupportTicket,
    actor: string,
    action: string,
  ): SupportTicket {
    ticket.updatedAt = this.now();
    ticket.history.push({ at: ticket.updatedAt, actor, action });
    return cloneTicket(ticket);
  }
}

function cloneTicket(ticket: SupportTicket): SupportTicket {
  return {
    ...ticket,
    history: ticket.history.map((entry) => ({ ...entry })),
  };
}
