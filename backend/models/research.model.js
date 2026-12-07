import mongoose from "mongoose";

const researchSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    company: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },

    officialDomain: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 253,
      default: null,
    },

    companyDiscovery: {
      status: {
        type: String,
        enum: ["PENDING", "RESOLVED", "AMBIGUOUS", "NOT_FOUND", "FAILED"],
        default: "PENDING",
      },
      sources: {
        type: [
          {
            title: { type: String, trim: true, maxlength: 200 },
            url: { type: String, trim: true, maxlength: 500 },
          },
        ],
        default: [],
      },
    },

    executionStatus: {
      type: String,
      enum: ["RUNNING", "FINISHED", "FAILED"],
      default: "RUNNING",
      required: true,
    },

    researchStatus: {
      type: String,
      enum: ["PENDING", "COMPLETED", "PARTIAL", "FAILED"],
      default: "PENDING",
    },

    committeeStatus: {
      type: String,
      default: "PENDING",
    },

    verdict: {
      type: String,
      enum: ["INVEST", "HOLD", "AVOID", "INSUFFICIENT DATA"],
      default: null,
    },

    finalReport: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    agentResults: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    verificationResults: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    attempts: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    companyIdentity: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    financialSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    committeeMetadata: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    documentInfo: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    limitations: {
      type: [String],
      default: [],
    },

    failedAgents: {
      type: [String],
      default: [],
    },

    errorMessage: {
      type: String,
      default: null,
    },

    durationMs: {
      type: Number,
      default: null,
    },

    startedAt: {
      type: Date,
      default: Date.now,
    },

    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

researchSchema.index({
  userId: 1,
  createdAt: -1,
  _id: -1,
});

// Prevent multiple simultaneous research
// jobs for the same authenticated user.

researchSchema.index(
  {
    userId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      executionStatus: "RUNNING",
    },
    name: "one_running_research_per_user",
  }
);

const Research =
  mongoose.models.Research || mongoose.model("Research", researchSchema);

export default Research;
