param(
    [Parameter(ValueFromRemainingArguments=$true)]
    [string[]]$Args
)

aider --model deepseek/deepseek-reasoner @Args
