function getModelStatus() {
  return {
    trainedModelAvailable: false,
    activeMethod: "transparent-rule-based",
    message: "No trained machine-learning model is configured; risk scoring uses documented event rules.",
  };
}

module.exports = { getModelStatus };
