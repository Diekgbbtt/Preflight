// DraftStateService (#33 area): the single owner of the drafted-prompt state for a trajectory.
// The orchestrator integrates out-of-band feedback through this service, so every draft the
// quick review service grades is tied to an exact, versioned text. One integration step per
// iteration, enforced by order, so a score can always be attributed to the delta that produced it.

export interface DraftSnapshot {
  caseId: string;
  /** 0 = the initial draft as captured from the issue bank; 1..3 = after the Nth integration. */
  iteration: number;
  text: string;
  updatedAt: string;
}

export class DraftStateService {
  private current = new Map<string, DraftSnapshot>();
  private readonly history = new Map<string, DraftSnapshot[]>();

  init(caseId: string, text: string): DraftSnapshot {
    if (this.current.has(caseId)) throw new Error(`draft state already initialised for ${caseId}`);
    const snap: DraftSnapshot = { caseId, iteration: 0, text, updatedAt: new Date().toISOString() };
    this.current.set(caseId, snap);
    this.history.set(caseId, [snap]);
    return snap;
  }

  get(caseId: string): DraftSnapshot {
    const snap = this.current.get(caseId);
    if (!snap) throw new Error(`no draft state for ${caseId}`);
    return snap;
  }

  /** Apply one coherent integration produced out of band by the orchestrator. */
  integrate(caseId: string, iteration: number, integratedText: string): DraftSnapshot {
    if (!Number.isInteger(iteration) || iteration < 1) throw new Error("integration iteration must be an integer >= 1");
    const prev = this.get(caseId);
    if (prev.iteration !== iteration - 1) {
      throw new Error(`out-of-order integration for ${caseId}: state at ${prev.iteration}, wanted ${iteration - 1}`);
    }
    if (!integratedText.trim()) throw new Error(`empty integration for ${caseId} at iteration ${iteration}`);
    const snap: DraftSnapshot = { caseId, iteration, text: integratedText, updatedAt: new Date().toISOString() };
    this.current.set(caseId, snap);
    this.history.get(caseId)!.push(snap);
    return snap;
  }

  historyOf(caseId: string): DraftSnapshot[] {
    const h = this.history.get(caseId);
    if (!h) throw new Error(`no draft state for ${caseId}`);
    return [...h];
  }
}
