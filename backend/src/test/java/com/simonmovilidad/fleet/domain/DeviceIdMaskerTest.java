package com.simonmovilidad.fleet.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.simonmovilidad.fleet.domain.service.DeviceIdMasker;
import org.junit.jupiter.api.Test;

class DeviceIdMaskerTest {

    @Test
    void masksMiddleSegmentKeepingPrefixAndSuffix() {
        assertEquals("DEV-****-XC54", DeviceIdMasker.mask("DEV-A1B2-XC54"));
    }

    @Test
    void masksIdsWithMoreSegments() {
        assertEquals("DEV-****-XC54", DeviceIdMasker.mask("DEV-A1B2-Q9-XC54"));
    }

    @Test
    void idsWithoutSeparatorsKeepOnlyLastFour() {
        assertEquals("****9999", DeviceIdMasker.mask("ABCDEF9999"));
    }

    @Test
    void shortOrEmptyIdsAreFullyMasked() {
        assertEquals("****", DeviceIdMasker.mask("AB"));
        assertEquals("****", DeviceIdMasker.mask(""));
        assertEquals("****", DeviceIdMasker.mask(null));
    }
}
