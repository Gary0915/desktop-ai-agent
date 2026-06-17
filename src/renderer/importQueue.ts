export type ImportJobStatus = "waiting" | "importing" | "done" | "failed" | "canceled";

export interface ImportJob {
  id: string;
  filePath: string;
  name: string;
  status: ImportJobStatus;
  detail: string;
}

export function createImportJobs(filePaths: string[], timestamp = Date.now()): ImportJob[] {
  return filePaths.map((filePath, index) => ({
    id: `${timestamp}-${index}`,
    filePath,
    name: filePath.split(/[\\/]/).pop() ?? filePath,
    status: "waiting",
    detail: "Waiting"
  }));
}

export function startImportJob(jobs: ImportJob[], id: string): ImportJob[] {
  return updateJob(jobs, id, (job) => {
    if (job.status === "canceled") {
      return job;
    }

    return {
      ...job,
      status: "importing",
      detail: "Indexing"
    };
  });
}

export function completeImportJob(jobs: ImportJob[], id: string, detail: string): ImportJob[] {
  return updateJob(jobs, id, (job) => {
    if (job.status === "canceled") {
      return job;
    }

    return {
      ...job,
      status: "done",
      detail
    };
  });
}

export function failImportJob(jobs: ImportJob[], id: string, detail: string): ImportJob[] {
  return updateJob(jobs, id, (job) => {
    if (job.status === "canceled") {
      return job;
    }

    return {
      ...job,
      status: "failed",
      detail
    };
  });
}

export function cancelOrRemoveImportJob(jobs: ImportJob[], id: string): ImportJob[] {
  return jobs.flatMap((job) => {
    if (job.id !== id) {
      return [job];
    }

    if (job.status === "waiting" || job.status === "importing") {
      return [
        {
          ...job,
          status: "canceled",
          detail: "Canceled"
        }
      ];
    }

    return [];
  });
}

function updateJob(jobs: ImportJob[], id: string, update: (job: ImportJob) => ImportJob): ImportJob[] {
  return jobs.map((job) => (job.id === id ? update(job) : job));
}
