#ifndef PEAPOD_H_
#error __FILE__ should only be included AFTER <peapod.h>
#endif

#ifdef PEAPOD_H_

#ifndef PEAPOD_T_
#define PEAPOD_T_

template <unsigned char M, class T,
          typename std::enable_if<
              std::is_base_of<PeaPod::PeaPodModule, T>::value, int>::type = 0>
void PeaPod::callback_module(bool _, const FSM::fsm_timestamp_t &__) {
  if (M >= I2CIP_MUX_COUNT)
    return;

  if (I2CIP::MUX::pingMUX(PEAPOD_WIRENUM, M)) {

    if (I2CIP::modules[M] == nullptr) {
      I2CIP::modules[M] = new T();
      if (I2CIP::modules[M] == nullptr) {
        I2CIP::errlev[M] = I2CIP_ERR_HARD;
        return;
      }
    }
    I2CIP::errlev[M] = I2CIP::modules[M]->operator()();

    PeaPodModule *module = dynamic_cast<PeaPodModule *>(I2CIP::modules[M]);

    if (module != nullptr && I2CIP::errlev[M] == I2CIP_ERR_NONE &&
        !module->isInitialized()) {
      I2CIP::errlev[M] = module->initialize();

      module->setInitialized(I2CIP::errlev[M] == I2CIP_ERR_NONE);

      if (module->isInitialized()) {
        module->onInitialized();
      }
    } else if (module == nullptr) {
      I2CIP::errlev[M] = I2CIP_ERR_HARD;
    }

    //
    // if (I2CIP::errlev[M] == I2CIP_ERR_NONE)
    //     I2CIP::errlev[M] = ((PeaPodModule *)I2CIP::modules[M])->initialize();

  } else {
    I2CIP::errlev[M] = I2CIP_ERR_HARD;
  }

  if (I2CIP::modules[M] != nullptr && I2CIP::errlev[M] == I2CIP_ERR_HARD) {
    delete I2CIP::modules[M];
    I2CIP::modules[M] = nullptr;
  }
}

template <i2cip_fqa_t F, unsigned char P>
i2cip_errorlevel_t PeaPod::callback_mcp23017_digitalWrite(const bool &v) {
  if (I2CIP_FQA_SEG_MODULE(F) >= I2CIP_MUX_COUNT) {
    DebugJsonOut << F << " Invalid module index; Reporting Hard Error";
    return I2CIP_ERR_HARD;
  }
  PeaPodModule *module =
      dynamic_cast<PeaPodModule *>(I2CIP::modules[I2CIP_FQA_SEG_MODULE(F)]);

  if (I2CIP::modules[I2CIP_FQA_SEG_MODULE(F)] != nullptr && module != nullptr &&
      P < 16 &&
      ((I2CIP::errlev[I2CIP_FQA_SEG_MODULE(F)] == I2CIP_ERR_NONE &&
        module->isInitialized()) ||
       !v)) {

    i2cip_mcp23017_bitmask_t gpio_mask = 1u << P;
    i2cip_mcp23017_t gpio_data = v ? (1u << P) : 0u;
    i2cip_args_io_t gpio_args = {
        .g = false, .a = nullptr, .s = &gpio_data, .b = &gpio_mask};

    return I2CIP::modules[I2CIP_FQA_SEG_MODULE(F)]->operator()<MCP23017>(
        F, true, gpio_args, DebugJsonOut);
  }

  return I2CIP_ERR_HARD;
}

template <i2cip_fqa_t F, unsigned char P>
void PeaPod::callback_mcp23017_digitalWrite(bool _, const bool &v) {

  i2cip_errorlevel_t result = PeaPod::mcp23017_digitalWriteRetry<F, P>(v);

  if (result == I2CIP_ERR_HARD) {
    DebugJsonOut << F << " Hard error encountered during GPIO write";
    return;
  }
}

template <i2cip_fqa_t F, uint8_t P>
i2cip_errorlevel_t PeaPod::mcp23017_digitalWriteRetry(const bool &v) {
  if (I2CIP_FQA_SEG_MODULE(F) >= I2CIP_MUX_COUNT) {
    DebugJsonOut << F << " Invalid module index; Reporting Hard Error";
    return I2CIP_ERR_HARD;
  }

  i2cip_errorlevel_t result = callback_mcp23017_digitalWrite<F, P>(v);

  unsigned int retry_count = 0;
  while (retry_count < 10 && result == I2CIP_ERR_SOFT) {
    retry_count++;
    result = callback_mcp23017_digitalWrite<F, P>(v);
  }

  I2CIP::Module *raw_module = I2CIP::modules[I2CIP_FQA_SEG_MODULE(F)];

  if (raw_module == nullptr) {
    DebugJsonOut
        << (device && *device ? (*device)->getID() : I2CIP::fqaToString(F))
        << " raw_module is nullptr; Reporting Error: Module Unavailable";

    return I2CIP_ERR_HARD;
  }

  PeaPodModule *module = dynamic_cast<PeaPodModule *>(raw_module);

  if (!module) {
    DebugJsonOut << F
                 << " PeaPodModule cast failed; Reporting Software Error; "
                    "Incompatible Module Type";
    return I2CIP_ERR_HARD;
  }
  DebugJsonOut << F << " PeaPodModule cast successful; Reporting GPIO Error";
  module->reportGPIOState(F, P, result, v);
  return result;
}

template <i2cip_fqa_t F, unsigned char P>
void PeaPod::callback_pca9685_analogWrite(bool _, const FSM::Number &v) {
  if (P > PCA9685_CH15)
    return; // Invalid Channel
  if (I2CIP::errlev[I2CIP_FQA_SEG_MODULE(F)] == I2CIP_ERR_NONE &&
      I2CIP::modules[I2CIP_FQA_SEG_MODULE(F)] != nullptr) {

    i2cip_pca9685_chsel_t channel = (i2cip_pca9685_chsel_t)P;
    i2cip_pca9685_t data = (uint16_t)max(0, min(4096, (int)v));
    i2cip_args_io_t args = {
        .g = false, .a = nullptr, .s = &data, .b = &channel};

    I2CIP::modules[I2CIP_FQA_SEG_MODULE(F)]->operator()<PCA9685>(F, true, args,
                                                                 DebugJsonOut);
  }
}

template <i2cip_fqa_t F, unsigned char P>
void PeaPod::callback_pca9685_onOff(bool _, const bool &v) {
  if (P > PCA9685_CH15)
    return; // Invalid Channel
  if (I2CIP::errlev[I2CIP_FQA_SEG_MODULE(F)] == I2CIP_ERR_NONE &&
      I2CIP::modules[I2CIP_FQA_SEG_MODULE(F)] != nullptr) {

    i2cip_pca9685_chsel_t channel = (i2cip_pca9685_chsel_t)P;
    i2cip_pca9685_t data = v ? 4096 : 0;
    i2cip_args_io_t args = {
        .g = false, .a = nullptr, .s = &data, .b = &channel};

    I2CIP::modules[I2CIP_FQA_SEG_MODULE(F)]->operator()<PCA9685>(F, true, args,
                                                                 DebugJsonOut);
  }
}

#endif
#endif