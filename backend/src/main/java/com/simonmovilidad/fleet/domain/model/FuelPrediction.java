package com.simonmovilidad.fleet.domain.model;

/**
 * @param consumptionPctPerHour estimated burn rate (tank % per hour), always greater than 0
 * @param autonomyHours         hours of operation left at that burn rate
 * @param fuelPercent           latest fuel level used for the estimate
 */
public record FuelPrediction(double consumptionPctPerHour, double autonomyHours, double fuelPercent) {
}
