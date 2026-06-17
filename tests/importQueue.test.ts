import {
  cancelOrRemoveImportJob,
  completeImportJob,
  createImportJobs,
  failImportJob,
  startImportJob
} from "../src/renderer/importQueue";

describe("import queue helpers", () => {
  test("creates waiting jobs with display names", () => {
    const jobs = createImportJobs(["C:\\docs\\DTC_report.docx"], 100);

    expect(jobs).toEqual([
      {
        id: "100-0",
        filePath: "C:\\docs\\DTC_report.docx",
        name: "DTC_report.docx",
        status: "waiting",
        detail: "Waiting"
      }
    ]);
  });

  test("cancels waiting and importing jobs", () => {
    const waiting = createImportJobs(["a.docx"], 1);
    const importing = startImportJob(waiting, "1-0");

    expect(cancelOrRemoveImportJob(waiting, "1-0")[0]).toMatchObject({
      status: "canceled",
      detail: "Canceled"
    });
    expect(cancelOrRemoveImportJob(importing, "1-0")[0]).toMatchObject({
      status: "canceled",
      detail: "Canceled"
    });
  });

  test("removes terminal jobs", () => {
    const done = completeImportJob(createImportJobs(["a.docx"], 1), "1-0", "8 chunks");
    const failed = failImportJob(createImportJobs(["b.docx"], 2), "2-0", "Unsupported file");

    expect(cancelOrRemoveImportJob(done, "1-0")).toEqual([]);
    expect(cancelOrRemoveImportJob(failed, "2-0")).toEqual([]);
  });

  test("ignores completion and failure updates after cancellation", () => {
    const canceled = cancelOrRemoveImportJob(startImportJob(createImportJobs(["a.docx"], 1), "1-0"), "1-0");

    expect(completeImportJob(canceled, "1-0", "8 chunks")[0]).toMatchObject({
      status: "canceled",
      detail: "Canceled"
    });
    expect(failImportJob(canceled, "1-0", "late failure")[0]).toMatchObject({
      status: "canceled",
      detail: "Canceled"
    });
  });
});
