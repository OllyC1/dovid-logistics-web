import { describe, expect, it } from "vitest";
import { getBookingCreationFailure } from "@/features/orders/booking-error";

describe("booking creation errors", () => {
  it("turns a secured quote mismatch into a recoverable customer message", () => {
    expect(getBookingCreationFailure({ code: "P0001", message: "booking does not match confirmed quote" })).toEqual({
      message: "Your delivery details or payment choice changed after the price was created. Refresh the secure price and try again.",
      status: 409,
    });
  });

  it("turns an expired guest quote into a recoverable customer message", () => {
    expect(getBookingCreationFailure({ code: "P0001", message: "quote link is invalid or expired" })).toEqual({
      message: "This secure price has expired. Refresh the price and try again.",
      status: 409,
    });
  });

  it("does not expose unknown database errors", () => {
    expect(getBookingCreationFailure({ code: "XX000", message: "sensitive internal details" })).toEqual({
      message: "Booking could not be created. Please try again.",
      status: 400,
    });
  });
});
